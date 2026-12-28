export type DiffOp = 'equal' | 'add' | 'remove';

export interface DiffOptions {
  ignoreEdgeWhitespace: boolean;
  ignoreBlankLines: boolean;
  ignoreCase: boolean;
}

export const DEFAULT_DIFF_OPTIONS: DiffOptions = {
  ignoreEdgeWhitespace: false,
  ignoreBlankLines: false,
  ignoreCase: false,
};

export interface InlineSegment {
  type: DiffOp;
  text: string;
}

export interface DiffLine {
  type: DiffOp;
  oldLineNumber: number | null;
  newLineNumber: number | null;
  text: string;
  inline?: InlineSegment[];
}

export interface SideBySideRow {
  kind: 'equal' | 'add' | 'remove' | 'modify';
  left: DiffLine | null;
  right: DiffLine | null;
}

export interface DiffStats {
  beforeLines: number;
  afterLines: number;
  equalLines: number;
  addedLines: number;
  removedLines: number;
  changedBlocks: number;
  isIdentical: boolean;
}

export interface TextDiffResult {
  lines: DiffLine[];
  sideBySide: SideBySideRow[];
  stats: DiffStats;
  usedFallbackAlgorithm: boolean;
}

interface IndexedLine {
  lineNumber: number;
  raw: string;
  key: string;
}

const MAX_DP_CELLS = 250_000;
const MAX_INLINE_GRAPHEMES = 400;

export function normalizeNewlines(input: string): string {
  return input.replace(/\r\n?/g, '\n');
}

function splitGraphemes(text: string): string[] {
  if (!text) return [];
  const IntlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locale?: string,
      options?: { granularity: 'grapheme' },
    ) => { segment(input: string): Iterable<{ segment: string }> };
  };
  if (typeof IntlWithSegmenter.Segmenter === 'function') {
    const segmenter = new IntlWithSegmenter.Segmenter('ja', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (item) => item.segment);
  }
  return Array.from(text);
}

function buildLineKey(raw: string, options: DiffOptions): string {
  let key = options.ignoreEdgeWhitespace ? raw.trim() : raw;
  if (options.ignoreCase) {
    key = key.toLowerCase();
  }
  return key;
}

function prepareLines(text: string, options: DiffOptions): IndexedLine[] {
  if (text === '') return [];
  const normalized = normalizeNewlines(text);
  const rawLines = normalized.split('\n');
  const prepared: IndexedLine[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const raw = rawLines[i] ?? '';
    if (options.ignoreBlankLines && raw.trim() === '') {
      continue;
    }
    prepared.push({
      lineNumber: i + 1,
      raw,
      key: buildLineKey(raw, options),
    });
  }
  return prepared;
}

interface RawOp {
  type: DiffOp;
  left?: IndexedLine;
  right?: IndexedLine;
}

function diffSlicesDp(left: readonly IndexedLine[], right: readonly IndexedLine[]): RawOp[] {
  const m = left.length;
  const n = right.length;
  const cols = n + 1;
  const dp = new Int32Array((m + 1) * cols);

  for (let i = m - 1; i >= 0; i -= 1) {
    const leftKey = left[i]!.key;
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    for (let j = n - 1; j >= 0; j -= 1) {
      if (leftKey === right[j]!.key) {
        dp[rowOffset + j] = dp[nextRowOffset + (j + 1)]! + 1;
      } else {
        const down = dp[nextRowOffset + j]!;
        const rightVal = dp[rowOffset + (j + 1)]!;
        dp[rowOffset + j] = down >= rightVal ? down : rightVal;
      }
    }
  }

  const ops: RawOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (left[i]!.key === right[j]!.key) {
      ops.push({ type: 'equal', left: left[i], right: right[j] });
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * cols + j]! >= dp[i * cols + (j + 1)]!) {
      ops.push({ type: 'remove', left: left[i] });
      i += 1;
    } else {
      ops.push({ type: 'add', right: right[j] });
      j += 1;
    }
  }
  while (i < m) {
    ops.push({ type: 'remove', left: left[i] });
    i += 1;
  }
  while (j < n) {
    ops.push({ type: 'add', right: right[j] });
    j += 1;
  }
  return ops;
}

/**
 * Fallback greedy synchronization for very large inputs where full DP exceeds MAX_DP_CELLS.
 */
function diffSlicesGreedy(left: readonly IndexedLine[], right: readonly IndexedLine[]): RawOp[] {
  const rightIndexMap = new Map<string, number[]>();
  for (let j = 0; j < right.length; j += 1) {
    const key = right[j]!.key;
    const list = rightIndexMap.get(key);
    if (list) {
      list.push(j);
    } else {
      rightIndexMap.set(key, [j]);
    }
  }

  const ops: RawOp[] = [];
  let i = 0;
  let j = 0;
  const LOOKAHEAD = 64;

  while (i < left.length && j < right.length) {
    if (left[i]!.key === right[j]!.key) {
      ops.push({ type: 'equal', left: left[i], right: right[j] });
      i += 1;
      j += 1;
      continue;
    }

    // Look for nearest matching anchor within a bounded lookahead window
    let bestLeft = -1;
    let bestRight = -1;
    let bestDist = Number.POSITIVE_INFINITY;

    const maxI = Math.min(left.length, i + LOOKAHEAD);
    for (let li = i; li < maxI; li += 1) {
      const candidates = rightIndexMap.get(left[li]!.key);
      if (!candidates) continue;
      for (const rj of candidates) {
        if (rj < j) continue;
        if (rj >= j + LOOKAHEAD) break;
        const dist = (li - i) + (rj - j);
        if (dist < bestDist) {
          bestDist = dist;
          bestLeft = li;
          bestRight = rj;
        }
        break;
      }
    }

    if (bestLeft === -1) {
      ops.push({ type: 'remove', left: left[i] });
      ops.push({ type: 'add', right: right[j] });
      i += 1;
      j += 1;
    } else {
      while (i < bestLeft) {
        ops.push({ type: 'remove', left: left[i] });
        i += 1;
      }
      while (j < bestRight) {
        ops.push({ type: 'add', right: right[j] });
        j += 1;
      }
    }
  }

  while (i < left.length) {
    ops.push({ type: 'remove', left: left[i] });
    i += 1;
  }
  while (j < right.length) {
    ops.push({ type: 'add', right: right[j] });
    j += 1;
  }
  return ops;
}

function mergeSegments(segments: InlineSegment[]): InlineSegment[] {
  const merged: InlineSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      merged.push({ type: seg.type, text: seg.text });
    }
  }
  return merged;
}

export function computeInlineDiff(
  beforeLine: string,
  afterLine: string,
): { before: InlineSegment[]; after: InlineSegment[] } {
  if (beforeLine === afterLine) {
    return {
      before: beforeLine ? [{ type: 'equal', text: beforeLine }] : [],
      after: afterLine ? [{ type: 'equal', text: afterLine }] : [],
    };
  }

  const leftChars = splitGraphemes(beforeLine);
  const rightChars = splitGraphemes(afterLine);

  let prefix = 0;
  while (
    prefix < leftChars.length &&
    prefix < rightChars.length &&
    leftChars[prefix] === rightChars[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < leftChars.length - prefix &&
    suffix < rightChars.length - prefix &&
    leftChars[leftChars.length - 1 - suffix] === rightChars[rightChars.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const prefixText = leftChars.slice(0, prefix).join('');
  const suffixText = suffix > 0 ? leftChars.slice(leftChars.length - suffix).join('') : '';
  const midLeft = leftChars.slice(prefix, leftChars.length - suffix);
  const midRight = rightChars.slice(prefix, rightChars.length - suffix);

  if (
    midLeft.length > MAX_INLINE_GRAPHEMES ||
    midRight.length > MAX_INLINE_GRAPHEMES ||
    midLeft.length * midRight.length > 40_000
  ) {
    return {
      before: mergeSegments([
        { type: 'equal', text: prefixText },
        { type: 'remove', text: midLeft.join('') },
        { type: 'equal', text: suffixText },
      ]),
      after: mergeSegments([
        { type: 'equal', text: prefixText },
        { type: 'add', text: midRight.join('') },
        { type: 'equal', text: suffixText },
      ]),
    };
  }

  const m = midLeft.length;
  const n = midRight.length;
  const cols = n + 1;
  const dp = new Int32Array((m + 1) * cols);

  for (let i = m - 1; i >= 0; i -= 1) {
    const ch = midLeft[i];
    const row = i * cols;
    const nextRow = (i + 1) * cols;
    for (let j = n - 1; j >= 0; j -= 1) {
      if (ch === midRight[j]) {
        dp[row + j] = dp[nextRow + (j + 1)]! + 1;
      } else {
        const down = dp[nextRow + j]!;
        const rightVal = dp[row + (j + 1)]!;
        dp[row + j] = down >= rightVal ? down : rightVal;
      }
    }
  }

  const beforeMid: InlineSegment[] = [];
  const afterMid: InlineSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (midLeft[i] === midRight[j]) {
      const text = midLeft[i]!;
      beforeMid.push({ type: 'equal', text });
      afterMid.push({ type: 'equal', text });
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * cols + j]! >= dp[i * cols + (j + 1)]!) {
      beforeMid.push({ type: 'remove', text: midLeft[i]! });
      i += 1;
    } else {
      afterMid.push({ type: 'add', text: midRight[j]! });
      j += 1;
    }
  }
  while (i < m) {
    beforeMid.push({ type: 'remove', text: midLeft[i]! });
    i += 1;
  }
  while (j < n) {
    afterMid.push({ type: 'add', text: midRight[j]! });
    j += 1;
  }

  return {
    before: mergeSegments([
      { type: 'equal', text: prefixText },
      ...beforeMid,
      { type: 'equal', text: suffixText },
    ]),
    after: mergeSegments([
      { type: 'equal', text: prefixText },
      ...afterMid,
      { type: 'equal', text: suffixText },
    ]),
  };
}

export function computeTextDiff(
  beforeText: string,
  afterText: string,
  options: DiffOptions = DEFAULT_DIFF_OPTIONS,
): TextDiffResult {
  const leftLines = prepareLines(beforeText, options);
  const rightLines = prepareLines(afterText, options);

  let prefix = 0;
  while (
    prefix < leftLines.length &&
    prefix < rightLines.length &&
    leftLines[prefix]!.key === rightLines[prefix]!.key
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < leftLines.length - prefix &&
    suffix < rightLines.length - prefix &&
    leftLines[leftLines.length - 1 - suffix]!.key ===
      rightLines[rightLines.length - 1 - suffix]!.key
  ) {
    suffix += 1;
  }

  const midLeft = leftLines.slice(prefix, leftLines.length - suffix);
  const midRight = rightLines.slice(prefix, rightLines.length - suffix);

  let usedFallbackAlgorithm = false;
  let midOps: RawOp[] = [];
  if (midLeft.length === 0 && midRight.length === 0) {
    midOps = [];
  } else if (midLeft.length * midRight.length <= MAX_DP_CELLS) {
    midOps = diffSlicesDp(midLeft, midRight);
  } else {
    usedFallbackAlgorithm = true;
    midOps = diffSlicesGreedy(midLeft, midRight);
  }

  const allOps: RawOp[] = [];
  for (let i = 0; i < prefix; i += 1) {
    allOps.push({ type: 'equal', left: leftLines[i], right: rightLines[i] });
  }
  allOps.push(...midOps);
  for (let i = 0; i < suffix; i += 1) {
    const li = leftLines.length - suffix + i;
    const ri = rightLines.length - suffix + i;
    allOps.push({ type: 'equal', left: leftLines[li], right: rightLines[ri] });
  }

  const diffLines: DiffLine[] = allOps.map((op) => {
    if (op.type === 'equal') {
      return {
        type: 'equal',
        oldLineNumber: op.left!.lineNumber,
        newLineNumber: op.right!.lineNumber,
        text: op.right!.raw,
      };
    }
    if (op.type === 'remove') {
      return {
        type: 'remove',
        oldLineNumber: op.left!.lineNumber,
        newLineNumber: null,
        text: op.left!.raw,
      };
    }
    return {
      type: 'add',
      oldLineNumber: null,
      newLineNumber: op.right!.lineNumber,
      text: op.right!.raw,
    };
  });

  // Pair adjacent remove/add blocks for inline highlights and side-by-side layout
  const sideBySide: SideBySideRow[] = [];
  let equalLines = 0;
  let addedLines = 0;
  let removedLines = 0;
  let changedBlocks = 0;

  let idx = 0;
  while (idx < diffLines.length) {
    const current = diffLines[idx]!;
    if (current.type === 'equal') {
      equalLines += 1;
      sideBySide.push({
        kind: 'equal',
        left: current,
        right: current,
      });
      idx += 1;
      continue;
    }

    changedBlocks += 1;
    const removedChunk: DiffLine[] = [];
    while (idx < diffLines.length && diffLines[idx]!.type === 'remove') {
      removedChunk.push(diffLines[idx]!);
      removedLines += 1;
      idx += 1;
    }

    const addedChunk: DiffLine[] = [];
    while (idx < diffLines.length && diffLines[idx]!.type === 'add') {
      addedChunk.push(diffLines[idx]!);
      addedLines += 1;
      idx += 1;
    }

    const pairCount = Math.min(removedChunk.length, addedChunk.length);
    for (let k = 0; k < pairCount; k += 1) {
      const rem = removedChunk[k]!;
      const add = addedChunk[k]!;
      const inline = computeInlineDiff(rem.text, add.text);
      rem.inline = inline.before;
      add.inline = inline.after;
      sideBySide.push({
        kind: 'modify',
        left: rem,
        right: add,
      });
    }

    for (let k = pairCount; k < removedChunk.length; k += 1) {
      sideBySide.push({
        kind: 'remove',
        left: removedChunk[k]!,
        right: null,
      });
    }

    for (let k = pairCount; k < addedChunk.length; k += 1) {
      sideBySide.push({
        kind: 'add',
        left: null,
        right: addedChunk[k]!,
      });
    }
  }

  return {
    lines: diffLines,
    sideBySide,
    stats: {
      beforeLines: leftLines.length,
      afterLines: rightLines.length,
      equalLines,
      addedLines,
      removedLines,
      changedBlocks,
      isIdentical: addedLines === 0 && removedLines === 0,
    },
    usedFallbackAlgorithm,
  };
}

export function formatUnifiedDiff(
  result: TextDiffResult,
  beforeLabel = 'a/before.txt',
  afterLabel = 'b/after.txt',
): string {
  if (result.lines.length === 0) return '';
  const body = result.lines.map((line) => {
    const prefix = line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' ';
    return `${prefix}${line.text}`;
  });
  return [`--- ${beforeLabel}`, `+++ ${afterLabel}`, ...body].join('\n');
}
