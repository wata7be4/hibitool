import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PASSWORD_OPTIONS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  clampPasswordLength,
  defaultRandomInt,
  estimateCrackTimeLabel,
  evaluatePasswordStrength,
  generatePassword,
  generatePasswordBatch,
  getCharacterGroups,
} from './logic';

function createDeterministicRng(seed = 123456789): (maxExclusive: number) => number {
  let state = seed >>> 0;
  return (maxExclusive: number) => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state % maxExclusive;
  };
}

describe('password-generator logic', () => {
  it('clamps password length within supported bounds', () => {
    expect(clampPasswordLength(1)).toBe(MIN_PASSWORD_LENGTH);
    expect(clampPasswordLength(200)).toBe(MAX_PASSWORD_LENGTH);
    expect(clampPasswordLength(Number.NaN)).toBe(DEFAULT_PASSWORD_OPTIONS.length);
    expect(clampPasswordLength(16.4)).toBe(16);
  });

  it('includes at least one character from each enabled character group', () => {
    const rng = createDeterministicRng(42);
    const result = generatePassword(
      {
        length: 12,
        uppercase: true,
        lowercase: true,
        digits: true,
        symbols: true,
        excludeAmbiguous: false,
      },
      rng,
    );

    expect(result.password).toHaveLength(12);
    expect(/[A-Z]/.test(result.password)).toBe(true);
    expect(/[a-z]/.test(result.password)).toBe(true);
    expect(/[0-9]/.test(result.password)).toBe(true);
    expect(/[^A-Za-z0-9]/.test(result.password)).toBe(true);
    expect(result.entropyBits).toBeGreaterThan(70);
  });

  it('excludes ambiguous characters when excludeAmbiguous is enabled', () => {
    const rng = createDeterministicRng(99);
    const groups = getCharacterGroups({
      ...DEFAULT_PASSWORD_OPTIONS,
      excludeAmbiguous: true,
    });
    const combined = groups.join('');
    for (const ambiguous of ['0', 'O', 'o', '1', 'l', 'I']) {
      expect(combined.includes(ambiguous)).toBe(false);
    }

    for (let i = 0; i < 20; i += 1) {
      const { password } = generatePassword(
        { ...DEFAULT_PASSWORD_OPTIONS, length: 32, excludeAmbiguous: true },
        rng,
      );
      expect(/[0Oo1lI]/.test(password)).toBe(false);
    }
  });

  it('throws when no character groups are enabled', () => {
    expect(() =>
      generatePassword({
        length: 16,
        uppercase: false,
        lowercase: false,
        digits: false,
        symbols: false,
        excludeAmbiguous: false,
      }),
    ).toThrow('少なくとも1つ以上の文字種を選択してください。');
  });

  it('generates passwords using Web Crypto API without error', () => {
    const n = defaultRandomInt(10);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThan(10);

    const batch = generatePasswordBatch(DEFAULT_PASSWORD_OPTIONS, 5);
    expect(batch).toHaveLength(5);
    for (const item of batch) {
      expect(item.password).toHaveLength(16);
    }
  });

  it('evaluates empty and weak common passwords with clear warnings', () => {
    const emptyReport = evaluatePasswordStrength('');
    expect(emptyReport.score).toBe(0);
    expect(emptyReport.label).toBe('未入力');

    const commonWeak = evaluatePasswordStrength('password1234');
    expect(commonWeak.warnings.length).toBeGreaterThanOrEqual(2);
    expect(['very-weak', 'weak']).toContain(commonWeak.level);

    const repeated = evaluatePasswordStrength('aaabbbccc111');
    expect(repeated.warnings.some((w) => w.includes('同じ文字が3文字以上連続'))).toBe(true);

    const sequential = evaluatePasswordStrength('Abcd9876Xy!');
    expect(sequential.warnings.some((w) => w.includes('連続した数字やアルファベット順'))).toBe(
      true,
    );
  });

  it('rates long CSPRNG passwords with full character mix as very strong', () => {
    const generated = generatePassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      excludeAmbiguous: false,
    });
    const report = evaluatePasswordStrength(generated.password);
    expect(report.length).toBe(20);
    expect(report.hasUppercase).toBe(true);
    expect(report.hasLowercase).toBe(true);
    expect(report.hasDigits).toBe(true);
    expect(report.hasSymbols).toBe(true);
    expect(report.level).toBe('very-strong');
    expect(report.crackTimeEstimate).toBe('数万年以上');
  });

  it('formats crack time estimates across scales', () => {
    expect(estimateCrackTimeLabel(0)).toBe('-');
    expect(estimateCrackTimeLabel(20)).toBe('1秒未満');
    expect(estimateCrackTimeLabel(110)).toBe('数万年以上');
  });
});
