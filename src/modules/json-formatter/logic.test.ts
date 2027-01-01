import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMAT_OPTIONS,
  analyzeJsonText,
  buildExportFilename,
  buildJsonPath,
  repairJsoncLikeText,
  sortJsonKeysDeep,
  treeNodeMatchesQuery,
} from './logic';

describe('json-formatter logic', () => {
  it('returns empty status for whitespace-only input', () => {
    expect(analyzeJsonText('   \n\t ')).toEqual({ status: 'empty' });
  });

  it('formats JSON with 2 spaces, 4 spaces, tab, and minify', () => {
    const input = '{"b":1,"a":[true,"日本語"]}';

    const two = analyzeJsonText(input, { ...DEFAULT_FORMAT_OPTIONS, indent: '2' });
    expect(two.status).toBe('valid');
    if (two.status === 'valid') {
      expect(two.formatted).toBe('{\n  "b": 1,\n  "a": [\n    true,\n    "日本語"\n  ]\n}');
    }

    const four = analyzeJsonText(input, { ...DEFAULT_FORMAT_OPTIONS, indent: '4' });
    expect(four.status).toBe('valid');
    if (four.status === 'valid') {
      expect(four.formatted).toContain('\n    "b": 1,');
    }

    const tab = analyzeJsonText(input, { ...DEFAULT_FORMAT_OPTIONS, indent: 'tab' });
    expect(tab.status).toBe('valid');
    if (tab.status === 'valid') {
      expect(tab.formatted).toContain('\n\t"b": 1,');
    }

    const min = analyzeJsonText(input, { ...DEFAULT_FORMAT_OPTIONS, indent: 'minify' });
    expect(min.status).toBe('valid');
    if (min.status === 'valid') {
      expect(min.formatted).toBe('{"b":1,"a":[true,"日本語"]}');
    }
  });

  it('sorts object keys recursively while preserving array element order', () => {
    const input = {
      z: 1,
      a: [
        { d: 4, b: 2 },
        { c: 3, a: 1 },
      ],
    };
    const sorted = sortJsonKeysDeep(input) as typeof input;
    expect(Object.keys(sorted)).toEqual(['a', 'z']);
    expect(Object.keys(sorted.a[0])).toEqual(['b', 'd']);
    expect(Object.keys(sorted.a[1])).toEqual(['a', 'c']);
    expect(sorted.a[0].d).toBe(4);
    expect(sorted.a[1].c).toBe(3);
  });

  it('escapes non-ASCII characters as \\uXXXX when escapeUnicode is enabled', () => {
    const res = analyzeJsonText('{"greeting":"こんにちは"}', {
      ...DEFAULT_FORMAT_OPTIONS,
      indent: 'minify',
      escapeUnicode: true,
    });
    expect(res.status).toBe('valid');
    if (res.status === 'valid') {
      expect(res.formatted).toBe('{"greeting":"\\u3053\\u3093\\u306b\\u3061\\u306f"}');
    }
  });

  it('computes accurate JSON structure statistics', () => {
    const res = analyzeJsonText('{"user":{"name":"Alice","roles":["admin","dev"]},"ok":true}');
    expect(res.status).toBe('valid');
    if (res.status === 'valid') {
      expect(res.stats.rootType).toBe('object');
      expect(res.stats.objectCount).toBe(2);
      expect(res.stats.arrayCount).toBe(1);
      expect(res.stats.keyCount).toBe(4); // user, name, roles, ok
      expect(res.stats.totalNodes).toBe(7); // root, user, "Alice", roles, "admin", "dev", true
      expect(res.stats.maxDepth).toBe(4);
    }
  });

  it('locates exact line and column for syntax errors', () => {
    const bad = '{\n  "name": "Alice"\n  "age": 30\n}';
    const res = analyzeJsonText(bad);
    expect(res.status).toBe('error');
    if (res.status === 'error') {
      expect(res.line).toBe(3);
      expect(res.column).toBe(3);
      expect(res.lineText).toBe('  "age": 30');
    }
  });

  it('detects trailing commas and comments and offers safe JSONC repair without breaking URLs', () => {
    const jsonc = `{
      // API 設定
      "endpoint": "https://example.com/api/*keep*/",
      "retries": 3, /* リトライ回数 */
    }`;
    const res = analyzeJsonText(jsonc);
    expect(res.status).toBe('error');
    if (res.status === 'error') {
      expect(res.canAutoRepairJsonc).toBe(true);
    }

    const repaired = repairJsoncLikeText(jsonc);
    const parsed = JSON.parse(repaired) as { endpoint: string; retries: number };
    expect(parsed.endpoint).toBe('https://example.com/api/*keep*/');
    expect(parsed.retries).toBe(3);
  });

  it('detects single quotes, unclosed strings, and leading zeros', () => {
    const singleQuote = analyzeJsonText("{'a': 1}");
    expect(singleQuote.status).toBe('error');
    if (singleQuote.status === 'error') {
      expect(singleQuote.message).toContain('シングルクォート');
    }

    const unclosed = analyzeJsonText('{"a": "hello}');
    expect(unclosed.status).toBe('error');
    if (unclosed.status === 'error') {
      expect(unclosed.message).toContain('閉じ引用符');
    }

    const leadingZero = analyzeJsonText('{"n": 012}');
    expect(leadingZero.status).toBe('error');
    if (leadingZero.status === 'error') {
      expect(leadingZero.line).toBe(1);
      expect(leadingZero.message).toContain('先頭に不要な 0');
    }
  });

  it('flags multi-line JSONL input when analyzed in single JSON mode', () => {
    const jsonl = '{"id":1,"name":"A"}\n{"id":2,"name":"B"}';
    const res = analyzeJsonText(jsonl, { ...DEFAULT_FORMAT_OPTIONS, mode: 'json' });
    expect(res.status).toBe('error');
    if (res.status === 'error') {
      expect(res.looksLikeJsonl).toBe(true);
    }
  });

  it('parses and formats JSONL as normalized lines or JSON array', () => {
    const jsonl = '{"b": 2, "a": 1}\n\n{"d": 4, "c": 3}';

    const linesRes = analyzeJsonText(jsonl, {
      ...DEFAULT_FORMAT_OPTIONS,
      mode: 'jsonl',
      sortKeys: true,
      jsonlToArray: false,
    });
    expect(linesRes.status).toBe('valid');
    if (linesRes.status === 'valid') {
      expect(linesRes.lineCount).toBe(2);
      expect(linesRes.formatted).toBe('{"a":1,"b":2}\n{"c":3,"d":4}');
    }

    const arrayRes = analyzeJsonText(jsonl, {
      ...DEFAULT_FORMAT_OPTIONS,
      mode: 'jsonl',
      indent: '2',
      jsonlToArray: true,
    });
    expect(arrayRes.status).toBe('valid');
    if (arrayRes.status === 'valid') {
      expect(JSON.parse(arrayRes.formatted)).toEqual([
        { b: 2, a: 1 },
        { d: 4, c: 3 },
      ]);
    }
  });

  it('reports accurate line numbers for errors inside JSONL mode', () => {
    const badJsonl = '{"id":1}\n{"id":2}\n{"id": 3,}';
    const res = analyzeJsonText(badJsonl, { ...DEFAULT_FORMAT_OPTIONS, mode: 'jsonl' });
    expect(res.status).toBe('error');
    if (res.status === 'error') {
      expect(res.line).toBe(3);
      expect(res.message).toContain('3行目');
    }
  });

  it('builds readable JSONPath expressions with proper escaping', () => {
    expect(buildJsonPath(['users', 0, 'displayName'])).toBe('$.users[0].displayName');
    expect(buildJsonPath(['meta-data', 'first "key"'])).toBe(
      '$["meta-data"]["first \\"key\\""]',
    );
  });

  it('matches search queries against keys and nested primitive values', () => {
    const sample = { user: { name: '佐藤 花子', role: 'admin' }, active: false };
    expect(treeNodeMatchesQuery('user', sample.user, '花子')).toBe(true);
    expect(treeNodeMatchesQuery('user', sample.user, 'role')).toBe(true);
    expect(treeNodeMatchesQuery('active', sample.active, 'false')).toBe(true);
    expect(treeNodeMatchesQuery('user', sample.user, 'missing')).toBe(false);
  });

  it('builds clean export filenames for json and jsonl modes', () => {
    expect(buildExportFilename(null, 'json', false)).toBe('formatted.json');
    expect(buildExportFilename('logs.jsonl', 'jsonl', false)).toBe('logs-formatted.jsonl');
    expect(buildExportFilename('logs.jsonl', 'jsonl', true)).toBe('logs-formatted.json');
  });
});
