export type JsonIndentOption = '2' | '4' | 'tab' | 'minify';
export type JsonInputMode = 'json' | 'jsonl';

export interface FormatJsonOptions {
  indent: JsonIndentOption;
  sortKeys: boolean;
  escapeUnicode: boolean;
  mode: JsonInputMode;
  jsonlToArray: boolean;
}

export const DEFAULT_FORMAT_OPTIONS: FormatJsonOptions = {
  indent: '2',
  sortKeys: false,
  escapeUnicode: false,
  mode: 'json',
  jsonlToArray: false,
};

export type JsonRootType = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

export interface JsonStats {
  rootType: JsonRootType;
  totalNodes: number;
  maxDepth: number;
  keyCount: number;
  objectCount: number;
  arrayCount: number;
  inputBytes: number;
  outputBytes: number;
}

export interface JsonAnalysisSuccess {
  status: 'valid';
  mode: JsonInputMode;
  value: unknown;
  formatted: string;
  stats: JsonStats;
  lineCount: number;
}

export interface JsonAnalysisError {
  status: 'error';
  message: string;
  line: number;
  column: number;
  offset: number;
  lineText: string;
  pointerColumn: number;
  hint: string;
  canAutoRepairJsonc: boolean;
  looksLikeJsonl: boolean;
}

export interface JsonAnalysisEmpty {
  status: 'empty';
}

export type JsonAnalysisResult =
  | JsonAnalysisSuccess
  | JsonAnalysisError
  | JsonAnalysisEmpty;

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).byteLength;
}

export function getJsonRootType(value: unknown): JsonRootType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  switch (typeof value) {
    case 'object':
      return 'object';
    case 'string':
      return 'string';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      return 'null';
  }
}

export function sortJsonKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortJsonKeysDeep(item));
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(record).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const key of keys) {
      sorted[key] = sortJsonKeysDeep(record[key]);
    }
    return sorted;
  }
  return value;
}

export function escapeNonAsciiInJson(jsonText: string): string {
  let out = '';
  for (let i = 0; i < jsonText.length; i += 1) {
    const code = jsonText.charCodeAt(i);
    if (code <= 0x7f) {
      out += jsonText[i];
    } else {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    }
  }
  return out;
}

export function stringifyJsonValue(
  value: unknown,
  indent: JsonIndentOption,
  sortKeys: boolean,
  escapeUnicode: boolean,
): string {
  const prepared = sortKeys ? sortJsonKeysDeep(value) : value;
  const space =
    indent === 'minify' ? undefined : indent === 'tab' ? '\t' : indent === '4' ? 4 : 2;
  const serialized = JSON.stringify(prepared, null, space) ?? 'null';
  return escapeUnicode ? escapeNonAsciiInJson(serialized) : serialized;
}

export function computeJsonStats(
  value: unknown,
  inputText: string,
  outputText: string,
): JsonStats {
  let totalNodes = 0;
  let maxDepth = 0;
  let keyCount = 0;
  let objectCount = 0;
  let arrayCount = 0;

  const stack: Array<{ val: unknown; depth: number }> = [{ val: value, depth: 1 }];
  while (stack.length > 0) {
    const current = stack.pop()!;
    totalNodes += 1;
    if (current.depth > maxDepth) {
      maxDepth = current.depth;
    }

    const v = current.val;
    if (Array.isArray(v)) {
      arrayCount += 1;
      for (let i = v.length - 1; i >= 0; i -= 1) {
        stack.push({ val: v[i], depth: current.depth + 1 });
      }
    } else if (v !== null && typeof v === 'object') {
      objectCount += 1;
      const entries = Object.values(v as Record<string, unknown>);
      keyCount += entries.length;
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        stack.push({ val: entries[i], depth: current.depth + 1 });
      }
    }
  }

  return {
    rootType: getJsonRootType(value),
    totalNodes,
    maxDepth,
    keyCount,
    objectCount,
    arrayCount,
    inputBytes: getUtf8ByteLength(inputText),
    outputBytes: getUtf8ByteLength(outputText),
  };
}

/**
 * Strips JSONC-style comments (// and block comments) and trailing commas
 * outside of string literals without altering string contents.
 */
export function repairJsoncLikeText(text: string): string {
  // Pass 1: strip comments outside strings
  let withoutComments = '';
  let i = 0;
  let inString = false;
  let escaped = false;

  while (i < text.length) {
    const ch = text[i];
    if (inString) {
      withoutComments += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      withoutComments += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && text[i + 1] === '/') {
      i += 2;
      while (i < text.length && text[i] !== '\n' && text[i] !== '\r') {
        i += 1;
      }
      continue;
    }

    if (ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        if (text[i] === '\n') {
          withoutComments += '\n';
        }
        i += 1;
      }
      i += 2;
      continue;
    }

    withoutComments += ch;
    i += 1;
  }

  // Pass 2: strip trailing commas before } or ] outside strings
  let out = '';
  inString = false;
  escaped = false;
  for (let j = 0; j < withoutComments.length; j += 1) {
    const ch = withoutComments[j];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === ',') {
      let k = j + 1;
      while (k < withoutComments.length && /\s/.test(withoutComments[k])) {
        k += 1;
      }
      const nextNonWs = withoutComments[k];
      if (nextNonWs === '}' || nextNonWs === ']') {
        continue;
      }
    }

    out += ch;
  }

  return out;
}

export function offsetToLineColumn(
  text: string,
  offset: number,
): { line: number; column: number; lineText: string; pointerColumn: number } {
  const clamped = Math.max(0, Math.min(offset, text.length));
  let line = 1;
  let lineStart = 0;

  for (let i = 0; i < clamped; i += 1) {
    if (text[i] === '\n') {
      line += 1;
      lineStart = i + 1;
    }
  }

  let lineEnd = text.indexOf('\n', lineStart);
  if (lineEnd === -1) {
    lineEnd = text.length;
  }
  const rawLine = text.slice(lineStart, lineEnd).replace(/\r$/, '');
  const column = clamped - lineStart + 1;
  const pointerColumn = Math.max(0, Math.min(column - 1, rawLine.length));

  return {
    line,
    column,
    lineText: rawLine,
    pointerColumn,
  };
}

interface ScannerError {
  offset: number;
  message: string;
  hint: string;
}

/**
 * Deterministic recursive-descent JSON syntax locator so line/column/reason
 * are accurate across all JS engines regardless of JSON.parse message format.
 */
export function locateJsonSyntaxError(text: string): ScannerError | null {
  let pos = 0;
  const len = text.length;

  function skipWhitespace() {
    while (pos < len) {
      const ch = text[pos];
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
        pos += 1;
      } else {
        break;
      }
    }
  }

  function scanString(): ScannerError | null {
    const start = pos;
    pos += 1; // opening "
    while (pos < len) {
      const ch = text[pos];
      const code = ch.charCodeAt(0);
      if (ch === '"') {
        pos += 1;
        return null;
      }
      if (ch === '\\') {
        pos += 1;
        if (pos >= len) {
          return {
            offset: pos - 1,
            message: '文字列内のエスケープが途中で終了しています。',
            hint: 'バックスラッシュ（\\）の後ろに有効なエスケープ文字が必要です。',
          };
        }
        const esc = text[pos];
        if (
          esc === '"' ||
          esc === '\\' ||
          esc === '/' ||
          esc === 'b' ||
          esc === 'f' ||
          esc === 'n' ||
          esc === 'r' ||
          esc === 't'
        ) {
          pos += 1;
        } else if (esc === 'u') {
          pos += 1;
          for (let h = 0; h < 4; h += 1) {
            if (pos >= len || !/[0-9a-fA-F]/.test(text[pos])) {
              return {
                offset: pos,
                message: 'Unicode エスケープ（\\uXXXX）の形式が不正です。',
                hint: '\\u の後ろには4桁の16進数（0-9, a-f）が必要です。',
              };
            }
            pos += 1;
          }
        } else {
          return {
            offset: pos,
            message: `不正なエスケープシーケンス "\\${esc}" があります。`,
            hint: 'JSONで使えるエスケープは \\", \\\\, \\/, \\b, \\f, \\n, \\r, \\t, \\uXXXX のみです。',
          };
        }
      } else if (code < 0x20) {
        return {
          offset: pos,
          message: '文字列内にエスケープされていない制御文字（改行・タブ等）があります。',
          hint: '文字列内の改行は \\n、タブは \\t にエスケープしてください。',
        };
      } else {
        pos += 1;
      }
    }
    return {
      offset: start,
      message: '文字列の閉じ引用符（"）が見つかりません。',
      hint: '対応するダブルクォート（"）で文字列を閉じてください。',
    };
  }

  function scanNumber(): ScannerError | null {
    const start = pos;
    if (text[pos] === '-') {
      pos += 1;
    }
    if (pos >= len || text[pos] < '0' || text[pos] > '9') {
      return {
        offset: start,
        message: '数値の形式が不正です。',
        hint: 'マイナス記号（-）の後ろには数字が必要です。',
      };
    }
    if (text[pos] === '0') {
      pos += 1;
      if (pos < len && text[pos] >= '0' && text[pos] <= '9') {
        return {
          offset: pos,
          message: '数値の先頭に不要な 0（ゼロ埋め）があります。',
          hint: 'JSON の数値では 01 のような先頭ゼロは許可されません。',
        };
      }
    } else {
      while (pos < len && text[pos] >= '0' && text[pos] <= '9') {
        pos += 1;
      }
    }
    if (pos < len && text[pos] === '.') {
      pos += 1;
      if (pos >= len || text[pos] < '0' || text[pos] > '9') {
        return {
          offset: pos,
          message: '小数点の後ろに数字がありません。',
          hint: '小数点（.）の後には1桁以上の数字が必要です。',
        };
      }
      while (pos < len && text[pos] >= '0' && text[pos] <= '9') {
        pos += 1;
      }
    }
    if (pos < len && (text[pos] === 'e' || text[pos] === 'E')) {
      pos += 1;
      if (pos < len && (text[pos] === '+' || text[pos] === '-')) {
        pos += 1;
      }
      if (pos >= len || text[pos] < '0' || text[pos] > '9') {
        return {
          offset: pos,
          message: '指数表記（e/E）の後ろに数字がありません。',
          hint: '指数部には1桁以上の数字が必要です。',
        };
      }
      while (pos < len && text[pos] >= '0' && text[pos] <= '9') {
        pos += 1;
      }
    }
    return null;
  }

  function scanValue(): ScannerError | null {
    skipWhitespace();
    if (pos >= len) {
      return {
        offset: pos,
        message: '値が途中で途切れています。',
        hint: 'JSON の値（オブジェクト・配列・文字列・数値など）が必要です。',
      };
    }

    const ch = text[pos];
    if (ch === '{') {
      return scanObject();
    }
    if (ch === '[') {
      return scanArray();
    }
    if (ch === '"') {
      return scanString();
    }
    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      return scanNumber();
    }
    if (text.startsWith('true', pos)) {
      pos += 4;
      return null;
    }
    if (text.startsWith('false', pos)) {
      pos += 5;
      return null;
    }
    if (text.startsWith('null', pos)) {
      pos += 4;
      return null;
    }
    if (ch === '/' && (text[pos + 1] === '/' || text[pos + 1] === '*')) {
      return {
        offset: pos,
        message: 'JSON 標準ではコメント（// や /* */）は使用できません。',
        hint: '「コメント・末尾カンマを除去して修復」ボタンで標準 JSON に変換できます。',
      };
    }
    if (ch === "'") {
      return {
        offset: pos,
        message: "シングルクォート（'）は使用できません。",
        hint: 'JSON のキーと文字列はすべてダブルクォート（"）で囲む必要があります。',
      };
    }
    if (text.startsWith('undefined', pos) || text.startsWith('NaN', pos) || text.startsWith('Infinity', pos)) {
      return {
        offset: pos,
        message: 'JavaScript 固有の値（undefined / NaN / Infinity）は JSON で使用できません。',
        hint: '代わりに null や文字列（"..."）を使用してください。',
      };
    }
    return {
      offset: pos,
      message: `予期しない文字 "${ch}" が見つかりました。`,
      hint: '引用符の付け忘れや余分な記号がないか確認してください。',
    };
  }

  function scanArray(): ScannerError | null {
    pos += 1; // [
    skipWhitespace();
    if (pos < len && text[pos] === ']') {
      pos += 1;
      return null;
    }
    while (true) {
      const err = scanValue();
      if (err) return err;
      skipWhitespace();
      if (pos >= len) {
        return {
          offset: pos,
          message: '配列の閉じ括弧（]）が見つかりません。',
          hint: '対応する "]" で配列を閉じてください。',
        };
      }
      if (text[pos] === ']') {
        pos += 1;
        return null;
      }
      if (text[pos] === ',') {
        const commaPos = pos;
        pos += 1;
        skipWhitespace();
        if (pos < len && text[pos] === ']') {
          return {
            offset: commaPos,
            message: '配列の末尾に余分なカンマ（,）があります。',
            hint: '最後の要素の後ろにあるカンマを削除してください。',
          };
        }
        continue;
      }
      return {
        offset: pos,
        message: '配列要素の間にカンマ（,）または閉じ括弧（]）が必要です。',
        hint: '直前の行末にカンマ（,）を書き忘れていないか確認してください。',
      };
    }
  }

  function scanObject(): ScannerError | null {
    pos += 1; // {
    skipWhitespace();
    if (pos < len && text[pos] === '}') {
      pos += 1;
      return null;
    }
    while (true) {
      skipWhitespace();
      if (pos >= len) {
        return {
          offset: pos,
          message: 'オブジェクトの閉じ括弧（}）が見つかりません。',
          hint: '対応する "}" でオブジェクトを閉じてください。',
        };
      }
      if (text[pos] === '/' && (text[pos + 1] === '/' || text[pos + 1] === '*')) {
        return {
          offset: pos,
          message: 'JSON 標準ではコメント（// や /* */）は使用できません。',
          hint: '「コメント・末尾カンマを除去して修復」ボタンで標準 JSON に変換できます。',
        };
      }
      if (text[pos] !== '"') {
        if (text[pos] === "'") {
          return {
            offset: pos,
            message: "オブジェクトのキーにシングルクォート（'）は使えません。",
            hint: 'キーはダブルクォート（"key"）で囲む必要があります。',
          };
        }
        return {
          offset: pos,
          message: 'オブジェクトのキーはダブルクォート（"）で囲む必要があります。',
          hint: 'キー名が "key": の形式になっているか確認してください。',
        };
      }
      const keyErr = scanString();
      if (keyErr) return keyErr;

      skipWhitespace();
      if (pos >= len || text[pos] !== ':') {
        return {
          offset: pos,
          message: 'キーの後ろにコロン（:）が必要です。',
          hint: '"key": value のようにコロンで区切ってください。',
        };
      }
      pos += 1; // :

      const valErr = scanValue();
      if (valErr) return valErr;

      skipWhitespace();
      if (pos >= len) {
        return {
          offset: pos,
          message: 'オブジェクトの閉じ括弧（}）が見つかりません。',
          hint: '対応する "}" でオブジェクトを閉じてください。',
        };
      }
      if (text[pos] === '}') {
        pos += 1;
        return null;
      }
      if (text[pos] === ',') {
        const commaPos = pos;
        pos += 1;
        skipWhitespace();
        if (pos < len && text[pos] === '}') {
          return {
            offset: commaPos,
            message: 'オブジェクトの末尾に余分なカンマ（,）があります。',
            hint: '最後のプロパティの後ろにあるカンマを削除してください。',
          };
        }
        continue;
      }
      return {
        offset: pos,
        message: 'プロパティの間にカンマ（,）または閉じ括弧（}）が必要です。',
        hint: '直前の行末にカンマ（,）を書き忘れていないか確認してください。',
      };
    }
  }

  // Strip UTF-8 BOM if present at index 0
  if (text.startsWith('\uFEFF')) {
    return {
      offset: 0,
      message: '先頭に UTF-8 BOM（不可視文字）が含まれています。',
      hint: '先頭の BOM を除去すると正常にパースできます。',
    };
  }

  const rootErr = scanValue();
  if (rootErr) return rootErr;

  skipWhitespace();
  if (pos < len) {
    return {
      offset: pos,
      message: 'JSON データの終了後に余分な文字が続いています。',
      hint: '複数行のログ（JSONL / NDJSON）の場合は、入力モードを「JSONL」に切り替えてください。',
    };
  }

  return null;
}

function detectIfLooksLikeJsonl(text: string): boolean {
  const nonEmptyLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (nonEmptyLines.length < 2) return false;
  let validLines = 0;
  for (const line of nonEmptyLines.slice(0, 10)) {
    try {
      JSON.parse(line);
      validLines += 1;
    } catch {
      return false;
    }
  }
  return validLines >= 2;
}

export function analyzeJsonText(
  rawText: string,
  options: FormatJsonOptions = DEFAULT_FORMAT_OPTIONS,
): JsonAnalysisResult {
  if (!rawText.trim()) {
    return { status: 'empty' };
  }

  if (options.mode === 'jsonl') {
    const rawLines = rawText.split(/\r?\n/);
    const parsedItems: unknown[] = [];
    const normalizedLines: string[] = [];

    for (let idx = 0; idx < rawLines.length; idx += 1) {
      const lineStr = rawLines[idx];
      const trimmed = lineStr.trim();
      if (!trimmed) continue;

      try {
        const parsed = JSON.parse(trimmed) as unknown;
        parsedItems.push(parsed);
        if (!options.jsonlToArray) {
          normalizedLines.push(
            stringifyJsonValue(parsed, 'minify', options.sortKeys, options.escapeUnicode),
          );
        }
      } catch (err) {
        const scannerErr = locateJsonSyntaxError(trimmed);
        const colOffset = lineStr.indexOf(trimmed);
        const errorColInLine = (scannerErr ? scannerErr.offset : 0) + Math.max(0, colOffset);
        return {
          status: 'error',
          message: scannerErr
            ? `${idx + 1}行目: ${scannerErr.message}`
            : `${idx + 1}行目の JSON 解析に失敗しました（${err instanceof Error ? err.message : '構文エラー'}）。`,
          line: idx + 1,
          column: errorColInLine + 1,
          offset: errorColInLine,
          lineText: lineStr,
          pointerColumn: Math.min(errorColInLine, lineStr.length),
          hint: scannerErr?.hint ?? '各行が独立した有効な JSON になっているか確認してください。',
          canAutoRepairJsonc: false,
          looksLikeJsonl: false,
        };
      }
    }

    if (parsedItems.length === 0) {
      return { status: 'empty' };
    }

    const formatted = options.jsonlToArray
      ? stringifyJsonValue(parsedItems, options.indent, options.sortKeys, options.escapeUnicode)
      : normalizedLines.join('\n');

    return {
      status: 'valid',
      mode: 'jsonl',
      value: parsedItems,
      formatted,
      stats: computeJsonStats(parsedItems, rawText, formatted),
      lineCount: parsedItems.length,
    };
  }

  try {
    const parsed = JSON.parse(rawText) as unknown;
    const formatted = stringifyJsonValue(
      parsed,
      options.indent,
      options.sortKeys,
      options.escapeUnicode,
    );
    return {
      status: 'valid',
      mode: 'json',
      value: parsed,
      formatted,
      stats: computeJsonStats(parsed, rawText, formatted),
      lineCount: 1,
    };
  } catch (err) {
    const scannerErr = locateJsonSyntaxError(rawText);
    const offset = scannerErr ? scannerErr.offset : 0;
    const loc = offsetToLineColumn(rawText, offset);

    let canAutoRepairJsonc = false;
    const repaired = repairJsoncLikeText(rawText);
    if (repaired.trim() && repaired !== rawText) {
      try {
        JSON.parse(repaired);
        canAutoRepairJsonc = true;
      } catch {
        canAutoRepairJsonc = false;
      }
    }

    const looksLikeJsonl = detectIfLooksLikeJsonl(rawText);

    return {
      status: 'error',
      message: scannerErr
        ? scannerErr.message
        : err instanceof Error
          ? err.message
          : 'JSON の構文エラーが見つかりました。',
      line: loc.line,
      column: loc.column,
      offset,
      lineText: loc.lineText,
      pointerColumn: loc.pointerColumn,
      hint: scannerErr?.hint ?? '括弧・引用符・カンマの対応を確認してください。',
      canAutoRepairJsonc,
      looksLikeJsonl,
    };
  }
}

export function buildJsonPath(segments: ReadonlyArray<string | number>): string {
  let path = '$';
  for (const seg of segments) {
    if (typeof seg === 'number') {
      path += `[${seg}]`;
    } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(seg)) {
      path += `.${seg}`;
    } else {
      const escaped = seg.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      path += `["${escaped}"]`;
    }
  }
  return path;
}

export function treeNodeMatchesQuery(
  key: string | number | null,
  value: unknown,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  if (key !== null && String(key).toLowerCase().includes(normalizedQuery)) {
    return true;
  }
  if (value === null) {
    return 'null'.includes(normalizedQuery);
  }
  if (typeof value !== 'object') {
    return String(value).toLowerCase().includes(normalizedQuery);
  }

  // Iterative search with visit cap to keep UI responsive on huge inputs
  const stack: unknown[] = [value];
  let visited = 0;
  const MAX_SEARCH_NODES = 10000;

  while (stack.length > 0 && visited < MAX_SEARCH_NODES) {
    const cur = stack.pop();
    visited += 1;
    if (cur === null) {
      if ('null'.includes(normalizedQuery)) return true;
      continue;
    }
    if (typeof cur !== 'object') {
      if (String(cur).toLowerCase().includes(normalizedQuery)) return true;
      continue;
    }
    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i -= 1) {
        stack.push(cur[i]);
      }
    } else {
      const entries = Object.entries(cur as Record<string, unknown>);
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const [k, v] = entries[i];
        if (k.toLowerCase().includes(normalizedQuery)) return true;
        stack.push(v);
      }
    }
  }
  return false;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildExportFilename(
  sourceFileName: string | null,
  mode: JsonInputMode,
  jsonlToArray: boolean,
): string {
  const ext = mode === 'jsonl' && !jsonlToArray ? 'jsonl' : 'json';
  if (!sourceFileName) {
    return `formatted.${ext}`;
  }
  const base = sourceFileName.replace(/\.[^.]+$/, '') || 'formatted';
  return `${base}-formatted.${ext}`;
}
