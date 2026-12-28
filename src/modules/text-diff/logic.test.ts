import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DIFF_OPTIONS,
  computeInlineDiff,
  computeTextDiff,
  formatUnifiedDiff,
  normalizeNewlines,
} from './logic';

describe('text-diff logic', () => {
  it('handles empty inputs and identical texts', () => {
    const empty = computeTextDiff('', '');
    expect(empty.lines).toEqual([]);
    expect(empty.sideBySide).toEqual([]);
    expect(empty.stats.isIdentical).toBe(true);
    expect(empty.stats.beforeLines).toBe(0);
    expect(empty.stats.afterLines).toBe(0);

    const same = computeTextDiff('1行目\r\n2行目', '1行目\n2行目');
    expect(same.stats.isIdentical).toBe(true);
    expect(same.stats.equalLines).toBe(2);
    expect(same.stats.addedLines).toBe(0);
    expect(same.stats.removedLines).toBe(0);
    expect(same.lines.map((l) => l.type)).toEqual(['equal', 'equal']);
  });

  it('normalizes CRLF and CR newlines', () => {
    expect(normalizeNewlines('a\r\nb\rc\nd')).toBe('a\nb\nc\nd');
  });

  it('detects added, removed, and modified lines with inline segments', () => {
    const before = ['タイトル: 日々ツール', '変更前の説明文です。', '削除される行'].join('\n');
    const after = ['タイトル: 日々ツール', '変更後の説明文です。', '追加された行', '末尾行'].join(
      '\n',
    );

    const result = computeTextDiff(before, after);
    expect(result.stats.isIdentical).toBe(false);
    expect(result.stats.equalLines).toBe(1);
    expect(result.stats.removedLines).toBe(2);
    expect(result.stats.addedLines).toBe(3);
    expect(result.stats.changedBlocks).toBe(1);

    const modifyRow = result.sideBySide[1];
    expect(modifyRow?.kind).toBe('modify');
    expect(modifyRow?.left?.inline).toEqual([
      { type: 'equal', text: '変更' },
      { type: 'remove', text: '前' },
      { type: 'equal', text: 'の説明文です。' },
    ]);
    expect(modifyRow?.right?.inline).toEqual([
      { type: 'equal', text: '変更' },
      { type: 'add', text: '後' },
      { type: 'equal', text: 'の説明文です。' },
    ]);
  });

  it('preserves ZWJ emoji graphemes during inline diff', () => {
    const inline = computeInlineDiff('家族👨‍👩‍👧‍👦と散歩', '家族👨‍👩‍👧‍👦で旅行');
    expect(inline.before.some((seg) => seg.text.includes('👨‍👩‍👧‍👦') && seg.type === 'equal')).toBe(
      true,
    );
    expect(inline.after.some((seg) => seg.type === 'add' && seg.text.includes('旅行'))).toBe(true);
  });

  it('respects ignoreEdgeWhitespace, ignoreBlankLines, and ignoreCase options', () => {
    const before = '  Hello World  \n\nSecond Line';
    const after = 'hello world\n   \nsecond line';

    const strict = computeTextDiff(before, after, DEFAULT_DIFF_OPTIONS);
    expect(strict.stats.isIdentical).toBe(false);

    const relaxed = computeTextDiff(before, after, {
      ignoreEdgeWhitespace: true,
      ignoreBlankLines: true,
      ignoreCase: true,
    });
    expect(relaxed.stats.isIdentical).toBe(true);
    expect(relaxed.stats.equalLines).toBe(2);
    expect(relaxed.lines[0]?.text).toBe('hello world');
  });

  it('uses greedy fallback cleanly for very large differing inputs without hanging', () => {
    const beforeLines = Array.from({ length: 600 }, (_, i) => `old-line-${i}`);
    const afterLines = Array.from({ length: 600 }, (_, i) =>
      i % 50 === 0 ? `shared-anchor-${i}` : `new-line-${i}`,
    );
    beforeLines[0] = 'shared-anchor-0';
    beforeLines[599] = 'shared-anchor-599';
    afterLines[599] = 'shared-anchor-599';

    const result = computeTextDiff(beforeLines.join('\n'), afterLines.join('\n'));
    expect(result.usedFallbackAlgorithm).toBe(true);
    expect(result.stats.equalLines).toBeGreaterThanOrEqual(2);
    expect(result.stats.addedLines).toBeGreaterThan(0);
    expect(result.stats.removedLines).toBeGreaterThan(0);
  });

  it('formats standard unified diff output', () => {
    const result = computeTextDiff('line1\nold', 'line1\nnew');
    expect(formatUnifiedDiff(result)).toBe(
      ['--- a/before.txt', '+++ b/after.txt', ' line1', '-old', '+new'].join('\n'),
    );
    expect(formatUnifiedDiff(computeTextDiff('', ''))).toBe('');
  });
});
