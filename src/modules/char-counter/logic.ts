export interface TextAnalysis {
  characters: number;
  charactersNoSpaces: number;
  charactersNoNewlines: number;
  lines: number;
  nonEmptyLines: number;
  paragraphs: number;
  words: number;
  utf8Bytes: number;
  manuscriptPages: number;
  readingMinutes: number;
}

const graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('ja', { granularity: 'grapheme' })
    : null;

const utf8Encoder = new TextEncoder();

export function countGraphemes(text: string): number {
  if (!text) return 0;
  if (graphemeSegmenter) {
    let count = 0;
    for (const _segment of graphemeSegmenter.segment(text)) {
      count += 1;
    }
    return count;
  }
  return Array.from(text).length;
}

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function analyzeText(input: string): TextAnalysis {
  if (!input) {
    return {
      characters: 0,
      charactersNoSpaces: 0,
      charactersNoNewlines: 0,
      lines: 0,
      nonEmptyLines: 0,
      paragraphs: 0,
      words: 0,
      utf8Bytes: 0,
      manuscriptPages: 0,
      readingMinutes: 0,
    };
  }

  const normalized = normalizeNewlines(input);
  const characters = countGraphemes(normalized);
  const charactersNoNewlines = countGraphemes(normalized.replace(/\n/g, ''));
  const charactersNoSpaces = countGraphemes(normalized.replace(/\s+/g, ''));

  const splitLines = normalized.split('\n');
  const lines = splitLines.length;
  const nonEmptyLines = splitLines.filter((line) => line.trim().length > 0).length;

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0).length;

  const trimmed = normalized.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;

  const utf8Bytes = utf8Encoder.encode(normalized).byteLength;
  const manuscriptPages = charactersNoNewlines === 0 ? 0 : Math.ceil(charactersNoNewlines / 400);
  const readingMinutes =
    charactersNoSpaces === 0 ? 0 : Math.max(1, Math.ceil(charactersNoSpaces / 500));

  return {
    characters,
    charactersNoSpaces,
    charactersNoNewlines,
    lines,
    nonEmptyLines,
    paragraphs,
    words,
    utf8Bytes,
    manuscriptPages,
    readingMinutes,
  };
}
