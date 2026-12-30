export type Delimiter = ',' | '\t' | ';';
export type EncodingChoice = 'auto' | 'utf-8' | 'shift_jis';
export type DetectedEncoding = 'utf-8-bom' | 'utf-8' | 'shift_jis';
export type OutputFormat = 'csv' | 'tsv' | 'markdown' | 'json-objects' | 'json-arrays';
export type SortDirection = 'asc' | 'desc';

export interface DecodeBytesResult {
  text: string;
  detectedEncoding: DetectedEncoding;
}

export interface ParsedTable {
  headers: string[];
  rows: string[][];
  columnCount: number;
  totalRows: number;
  jaggedRowCount: number;
}

export interface ParseCsvOptions {
  delimiter: Delimiter;
  hasHeader: boolean;
  trimCells: boolean;
  skipEmptyRows: boolean;
}

export interface SortSpec {
  columnIndex: number;
  direction: SortDirection;
}

export const DEFAULT_PARSE_OPTIONS: ParseCsvOptions = {
  delimiter: ',',
  hasHeader: true,
  trimCells: false,
  skipEmptyRows: true,
};

export function decodeCsvBytes(
  bytes: Uint8Array,
  encoding: EncodingChoice = 'auto',
): DecodeBytesResult {
  const hasUtf8Bom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

  if (encoding === 'shift_jis') {
    const decoder = new TextDecoder('shift_jis');
    return {
      text: decoder.decode(bytes),
      detectedEncoding: 'shift_jis',
    };
  }

  if (encoding === 'utf-8') {
    const decoder = new TextDecoder('utf-8');
    const decoded = decoder.decode(hasUtf8Bom ? bytes.subarray(3) : bytes);
    return {
      text: decoded,
      detectedEncoding: hasUtf8Bom ? 'utf-8-bom' : 'utf-8',
    };
  }

  // auto: BOM -> strict UTF-8 -> fallback Shift_JIS
  if (hasUtf8Bom) {
    const decoder = new TextDecoder('utf-8');
    return {
      text: decoder.decode(bytes.subarray(3)),
      detectedEncoding: 'utf-8-bom',
    };
  }

  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true });
    return {
      text: strictUtf8.decode(bytes),
      detectedEncoding: 'utf-8',
    };
  } catch {
    const sjis = new TextDecoder('shift_jis');
    return {
      text: sjis.decode(bytes),
      detectedEncoding: 'shift_jis',
    };
  }
}

export function detectDelimiter(rawText: string): Delimiter {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) return ',';

  const candidates: readonly Delimiter[] = ['\t', ',', ';'];
  const sampleLines: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""';
        i += 1;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      if (current.trim().length > 0) {
        sampleLines.push(current);
        if (sampleLines.length >= 10) break;
      }
      current = '';
    } else {
      current += ch;
    }
  }
  if (sampleLines.length < 10 && current.trim().length > 0) {
    sampleLines.push(current);
  }

  if (sampleLines.length === 0) return ',';

  let bestDelimiter: Delimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => countUnquotedDelimiter(line, delim));
    const nonZeroLines = counts.filter((c) => c > 0).length;
    if (nonZeroLines === 0) continue;

    const totalCount = counts.reduce((sum, c) => sum + c, 0);
    const avg = totalCount / counts.length;
    const variance =
      counts.reduce((sum, c) => sum + (c - avg) ** 2, 0) / counts.length;
    // Prefer delimiters present on every line with consistent counts
    const score = nonZeroLines * 100 + avg * 10 - variance * 15;
    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

function countUnquotedDelimiter(line: string, delimiter: Delimiter): number {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      count += 1;
    }
  }
  return count;
}

export function parseDelimitedRecords(rawText: string, delimiter: Delimiter): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  if (text.length === 0) return [];

  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let atFieldStart = true;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (atFieldStart && ch === '"') {
      inQuotes = true;
      atFieldStart = false;
      continue;
    }

    if (ch === delimiter) {
      row.push(field);
      field = '';
      atFieldStart = true;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      records.push(row);
      row = [];
      field = '';
      atFieldStart = true;
      continue;
    }

    field += ch;
    atFieldStart = false;
  }

  // Push last field if there is pending content or trailing delimiter
  if (field.length > 0 || row.length > 0 || !atFieldStart) {
    row.push(field);
    records.push(row);
  }

  return records;
}

export function parseCsvTable(rawText: string, options: ParseCsvOptions): ParsedTable {
  const rawRecords = parseDelimitedRecords(rawText, options.delimiter);
  const processedRecords = rawRecords
    .map((record) => (options.trimCells ? record.map((cell) => cell.trim()) : record))
    .filter((record) => {
      if (!options.skipEmptyRows) return true;
      return record.some((cell) => cell.trim().length > 0);
    });

  if (processedRecords.length === 0) {
    return {
      headers: [],
      rows: [],
      columnCount: 0,
      totalRows: 0,
      jaggedRowCount: 0,
    };
  }

  const columnCount = processedRecords.reduce((max, r) => Math.max(max, r.length), 0);

  let headers: string[];
  let dataRows: string[][];

  if (options.hasHeader) {
    const firstRow = processedRecords[0] ?? [];
    headers = Array.from({ length: columnCount }, (_, idx) => {
      const val = firstRow[idx] ?? '';
      return val.length > 0 ? val : `列 ${idx + 1}`;
    });
    dataRows = processedRecords.slice(1);
  } else {
    headers = Array.from({ length: columnCount }, (_, idx) => `列 ${idx + 1}`);
    dataRows = processedRecords;
  }

  const expectedWidth = options.hasHeader
    ? (processedRecords[0]?.length ?? columnCount)
    : columnCount;
  let jaggedRowCount = 0;
  for (const r of dataRows) {
    if (r.length !== expectedWidth) {
      jaggedRowCount += 1;
    }
  }

  const normalizedRows = dataRows.map((r) =>
    Array.from({ length: columnCount }, (_, idx) => r[idx] ?? ''),
  );

  return {
    headers,
    rows: normalizedRows,
    columnCount,
    totalRows: normalizedRows.length,
    jaggedRowCount,
  };
}

export function filterAndSortRows(
  rows: readonly string[][],
  query: string,
  sort: SortSpec | null,
): string[][] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)))
    : [...rows];

  if (!sort) {
    return filtered;
  }

  const { columnIndex, direction } = sort;
  const factor = direction === 'asc' ? 1 : -1;

  return [...filtered].sort((a, b) => {
    const av = (a[columnIndex] ?? '').trim();
    const bv = (b[columnIndex] ?? '').trim();

    if (av === '' && bv === '') return 0;
    if (av === '') return 1;
    if (bv === '') return -1;

    const an = parseNumericCell(av);
    const bn = parseNumericCell(bv);
    if (an !== null && bn !== null) {
      return (an - bn) * factor;
    }

    return av.localeCompare(bv, 'ja', { numeric: true }) * factor;
  });
}

function parseNumericCell(value: string): number | null {
  const cleaned = value.replace(/,/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function escapeDelimitedCell(value: string, delimiter: Delimiter): string {
  const needsQuotes =
    value.includes(delimiter) ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r');
  if (!needsQuotes) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

export function serializeDelimited(
  headers: readonly string[],
  rows: readonly string[][],
  delimiter: Delimiter,
  includeHeader: boolean,
): string {
  const lines: string[] = [];
  if (includeHeader && headers.length > 0) {
    lines.push(headers.map((cell) => escapeDelimitedCell(cell, delimiter)).join(delimiter));
  }
  for (const row of rows) {
    lines.push(row.map((cell) => escapeDelimitedCell(cell, delimiter)).join(delimiter));
  }
  return lines.join('\n');
}

export function serializeMarkdownTable(
  headers: readonly string[],
  rows: readonly string[][],
): string {
  if (headers.length === 0) return '';
  const escapeMd = (cell: string) =>
    cell.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();

  const headerLine = `| ${headers.map(escapeMd).join(' | ')} |`;
  const separatorLine = `| ${headers.map(() => '---').join(' | ')} |`;
  const dataLines = rows.map(
    (row) => `| ${headers.map((_, idx) => escapeMd(row[idx] ?? '')).join(' | ')} |`,
  );
  return [headerLine, separatorLine, ...dataLines].join('\n');
}

export function buildUniqueJsonKeys(headers: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((raw, idx) => {
    const base = raw.trim() || `col_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

export function serializeJsonTable(
  headers: readonly string[],
  rows: readonly string[][],
  mode: 'objects' | 'arrays',
  includeHeaderInArrays: boolean,
): string {
  if (headers.length === 0) return '[]';

  if (mode === 'arrays') {
    const data = includeHeaderInArrays ? [headers, ...rows] : rows;
    return JSON.stringify(data, null, 2);
  }

  const keys = buildUniqueJsonKeys(headers);
  const objects = rows.map((row) => {
    const record: Record<string, string> = {};
    keys.forEach((key, idx) => {
      record[key] = row[idx] ?? '';
    });
    return record;
  });
  return JSON.stringify(objects, null, 2);
}

export function formatConvertedOutput(
  table: ParsedTable,
  format: OutputFormat,
  hasHeader: boolean,
): string {
  if (table.columnCount === 0) return '';

  switch (format) {
    case 'csv':
      return serializeDelimited(table.headers, table.rows, ',', hasHeader);
    case 'tsv':
      return serializeDelimited(table.headers, table.rows, '\t', hasHeader);
    case 'markdown':
      return serializeMarkdownTable(table.headers, table.rows);
    case 'json-objects':
      return serializeJsonTable(table.headers, table.rows, 'objects', hasHeader);
    case 'json-arrays':
      return serializeJsonTable(table.headers, table.rows, 'arrays', hasHeader);
  }
}

export function createUtf8BomCsvBlobParts(csvText: string): Uint8Array {
  const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
  const body = new TextEncoder().encode(csvText.replace(/\r?\n/g, '\r\n'));
  const combined = new Uint8Array(bom.length + body.length);
  combined.set(bom, 0);
  combined.set(body, bom.length);
  return combined;
}

export function buildExportFilename(
  sourceFileName: string | null,
  format: OutputFormat | 'csv-bom',
): string {
  const rawBase = sourceFileName
    ? sourceFileName.replace(/\.[^.]+$/, '')
    : 'table-export';
  const safeBase = rawBase.replace(/[\\/:*?"<>|]/g, '_') || 'table-export';

  switch (format) {
    case 'csv':
      return `${safeBase}_utf8.csv`;
    case 'csv-bom':
      return `${safeBase}_excel_utf8bom.csv`;
    case 'tsv':
      return `${safeBase}.tsv`;
    case 'markdown':
      return `${safeBase}.md`;
    case 'json-objects':
    case 'json-arrays':
      return `${safeBase}.json`;
  }
}
