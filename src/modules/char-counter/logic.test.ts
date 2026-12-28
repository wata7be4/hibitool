import { describe, expect, it } from 'vitest';
import { analyzeText, countGraphemes } from './logic';

describe('char-counter logic', () => {
  it('returns all zeros for empty string', () => {
    expect(analyzeText('')).toEqual({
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
    });
  });

  it('counts Japanese text and UTF-8 bytes accurately', () => {
    const result = analyzeText('こんにちは');
    expect(result.characters).toBe(5);
    expect(result.charactersNoSpaces).toBe(5);
    expect(result.charactersNoNewlines).toBe(5);
    expect(result.lines).toBe(1);
    expect(result.paragraphs).toBe(1);
    expect(result.utf8Bytes).toBe(15);
    expect(result.manuscriptPages).toBe(1);
    expect(result.readingMinutes).toBe(1);
  });

  it('counts ZWJ emoji as a single grapheme', () => {
    expect(countGraphemes('👨‍👩‍👧‍👦')).toBe(1);
    expect(analyzeText('家族👨‍👩‍👧‍👦').characters).toBe(3);
  });

  it('normalizes CRLF and CR newlines consistently', () => {
    const crlf = analyzeText('1行目\r\n2行目\r\n\r\n段落2');
    const lf = analyzeText('1行目\n2行目\n\n段落2');
    expect(crlf).toEqual(lf);
    expect(crlf.lines).toBe(4);
    expect(crlf.nonEmptyLines).toBe(3);
    expect(crlf.paragraphs).toBe(2);
    expect(crlf.charactersNoNewlines).toBe(9);
  });

  it('strips ASCII and full-width spaces for charactersNoSpaces', () => {
    const result = analyzeText('a b　c');
    expect(result.characters).toBe(5);
    expect(result.charactersNoSpaces).toBe(3);
    expect(result.words).toBe(3);
  });

  it('calculates manuscript pages using 400 characters per page without newlines', () => {
    const exactly400 = 'あ'.repeat(400);
    expect(analyzeText(exactly400).manuscriptPages).toBe(1);
    expect(analyzeText(`${exactly400}\nい`).manuscriptPages).toBe(2);
  });
});
