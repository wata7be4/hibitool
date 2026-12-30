import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PARSE_OPTIONS,
  buildExportFilename,
  buildUniqueJsonKeys,
  createUtf8BomCsvBlobParts,
  decodeCsvBytes,
  detectDelimiter,
  filterAndSortRows,
  formatConvertedOutput,
  parseCsvTable,
  parseDelimitedRecords,
} from './logic';

describe('decodeCsvBytes', () => {
  it('detects UTF-8 BOM and strips it', () => {
    const body = new TextEncoder().encode('氏名,部署\n山田,開発');
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...body]);
    const res = decodeCsvBytes(withBom, 'auto');
    expect(res.detectedEncoding).toBe('utf-8-bom');
    expect(res.text).toBe('氏名,部署\n山田,開発');
  });

  it('detects plain UTF-8', () => {
    const bytes = new TextEncoder().encode('品名,価格\nりんご,150');
    const res = decodeCsvBytes(bytes, 'auto');
    expect(res.detectedEncoding).toBe('utf-8');
    expect(res.text).toBe('品名,価格\nりんご,150');
  });

  it('falls back to Shift_JIS when bytes are invalid UTF-8', () => {
    // Shift_JIS bytes for "名前,金額\nあ,100"
    // 名(0x96 0xBC) 前(0x91 0x4F) , 金(0x8B 0xE0) 額(0x8A 0x7A) \n あ(0x82 0xA0) , 100
    const sjisBytes = new Uint8Array([
      0x96, 0xbc, 0x91, 0x4f, 0x2c, 0x8b, 0xe0, 0x8a, 0x7a, 0x0a, 0x82, 0xa0, 0x2c, 0x31, 0x30,
      0x30,
    ]);
    const res = decodeCsvBytes(sjisBytes, 'auto');
    expect(res.detectedEncoding).toBe('shift_jis');
    expect(res.text).toBe('名前,金額\nあ,100');
  });
});

describe('detectDelimiter', () => {
  it('detects tab-delimited TSV even when cells contain commas', () => {
    const sample = '商品名\t金額\t備考\n"りんご, 青"\t1,200\t季節限定\nみかん\t800\t通常';
    expect(detectDelimiter(sample)).toBe('\t');
  });

  it('detects semicolon-delimited CSV', () => {
    const sample = 'name;score;note\nAlice;95;ok\nBob;88;good';
    expect(detectDelimiter(sample)).toBe(';');
  });

  it('defaults to comma for standard CSV', () => {
    const sample = 'id,title,amount\n1,"メモ, テスト",500';
    expect(detectDelimiter(sample)).toBe(',');
  });
});

describe('parseDelimitedRecords & parseCsvTable', () => {
  it('parses RFC 4180 quoted fields, escaped quotes, and embedded newlines', () => {
    const csv = '\uFEFF"見出し1","見出し2"\r\n"A, ""特記""","1行目\n2行目"\r\nB,通常';
    const records = parseDelimitedRecords(csv, ',');
    expect(records).toEqual([
      ['見出し1', '見出し2'],
      ['A, "特記"', '1行目\n2行目'],
      ['B', '通常'],
    ]);
  });

  it('normalizes jagged rows and counts mismatches', () => {
    const csv = 'a,b,c\n1,2\n3,4,5\n\n';
    const table = parseCsvTable(csv, DEFAULT_PARSE_OPTIONS);
    expect(table.headers).toEqual(['a', 'b', 'c']);
    expect(table.totalRows).toBe(2);
    expect(table.columnCount).toBe(3);
    expect(table.jaggedRowCount).toBe(1);
    expect(table.rows).toEqual([
      ['1', '2', ''],
      ['3', '4', '5'],
    ]);
  });

  it('generates column headers when hasHeader is false and trims cells when requested', () => {
    const csv = ' 佐藤 , 100 \n 鈴木 , 200 ';
    const table = parseCsvTable(csv, {
      delimiter: ',',
      hasHeader: false,
      trimCells: true,
      skipEmptyRows: true,
    });
    expect(table.headers).toEqual(['列 1', '列 2']);
    expect(table.rows).toEqual([
      ['佐藤', '100'],
      ['鈴木', '200'],
    ]);
  });
});

describe('filterAndSortRows', () => {
  const rows = [
    ['みかん', '1,200', 'B'],
    ['りんご', '350', 'A'],
    ['ぶどう', '', 'C'],
    ['バナナ', '900', 'A'],
  ];

  it('filters rows case-insensitively across all cells', () => {
    const filtered = filterAndSortRows(rows, 'a', null);
    expect(filtered).toHaveLength(2);
    expect(filtered.map((r) => r[0])).toEqual(['りんご', 'バナナ']);
  });

  it('sorts numeric values properly while keeping empty cells at the end', () => {
    const sortedAsc = filterAndSortRows(rows, '', { columnIndex: 1, direction: 'asc' });
    expect(sortedAsc.map((r) => r[0])).toEqual(['りんご', 'バナナ', 'みかん', 'ぶどう']);

    const sortedDesc = filterAndSortRows(rows, '', { columnIndex: 1, direction: 'desc' });
    expect(sortedDesc.map((r) => r[0])).toEqual(['みかん', 'バナナ', 'りんご', 'ぶどう']);
  });
});

describe('formatConvertedOutput & exports', () => {
  const table = parseCsvTable('項目,単価,メモ\n"A|B",1200,"改行\nあり"\nC,800,通常', {
    ...DEFAULT_PARSE_OPTIONS,
  });

  it('formats Markdown table escaping pipes and newlines', () => {
    const md = formatConvertedOutput(table, 'markdown', true);
    expect(md).toBe(
      [
        '| 項目 | 単価 | メモ |',
        '| --- | --- | --- |',
        '| A\\|B | 1200 | 改行 あり |',
        '| C | 800 | 通常 |',
      ].join('\n'),
    );
  });

  it('formats TSV with proper quoting', () => {
    const tsv = formatConvertedOutput(table, 'tsv', true);
    expect(tsv).toContain('項目\t単価\tメモ');
    expect(tsv).toContain('"改行\nあり"');
  });

  it('deduplicates duplicate/empty headers for JSON objects', () => {
    expect(buildUniqueJsonKeys(['name', '', 'name'])).toEqual(['name', 'col_2', 'name_2']);
    const jsonText = formatConvertedOutput(table, 'json-objects', true);
    const parsed = JSON.parse(jsonText);
    expect(parsed).toEqual([
      { 項目: 'A|B', 単価: '1200', メモ: '改行\nあり' },
      { 項目: 'C', 単価: '800', メモ: '通常' },
    ]);
  });

  it('prepends UTF-8 BOM and CRLF for Excel CSV export', () => {
    const bytes = createUtf8BomCsvBlobParts('a,b\n1,2');
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);
    expect(new TextDecoder('utf-8').decode(bytes.subarray(3))).toBe('a,b\r\n1,2');
  });

  it('builds safe export filenames', () => {
    expect(buildExportFilename('売上:2026.csv', 'csv-bom')).toBe('売上_2026_excel_utf8bom.csv');
    expect(buildExportFilename(null, 'markdown')).toBe('table-export.md');
  });
});
