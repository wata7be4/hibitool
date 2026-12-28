import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MASK_OPTIONS,
  isValidLuhn,
  maskSensitiveText,
  parseCustomWords,
} from './logic';

describe('text-masker logic', () => {
  it('returns empty result for empty input', () => {
    const result = maskSensitiveText('');
    expect(result.maskedText).toBe('');
    expect(result.totalMatches).toBe(0);
    expect(result.segments).toEqual([]);
    expect(result.mappings).toEqual([]);
  });

  it('masks emails, phone numbers, and postal codes with consistent numbered tags', () => {
    const input = [
      '連絡先: tanaka@example.com / 090-1234-5678',
      '再掲: tanaka@example.com、担当2: suzuki@example.org',
      '住所: 〒150-0001 東京都渋谷区（固定 03-1234-5678）',
    ].join('\n');

    const result = maskSensitiveText(input, DEFAULT_MASK_OPTIONS, 'numberedTag');

    expect(result.counts.email).toBe(3);
    expect(result.counts.phone).toBe(2);
    expect(result.counts.postalCode).toBe(1);
    expect(result.maskedText).toContain('[EMAIL_1] / [PHONE_1]');
    expect(result.maskedText).toContain('再掲: [EMAIL_1]、担当2: [EMAIL_2]');
    expect(result.maskedText).toContain('住所: [POSTAL_1] 東京都渋谷区（固定 [PHONE_2]）');
    expect(result.mappings.find((m) => m.original === 'tanaka@example.com')?.count).toBe(2);
  });

  it('validates credit card numbers with Luhn check and ignores invalid sequences or timestamps', () => {
    expect(isValidLuhn('4111-1111-1111-1111')).toBe(true);
    expect(isValidLuhn('4111-1111-1111-1112')).toBe(false);

    const input = 'カード: 4111-1111-1111-1111 / 非該当: 4111-1111-1111-1112 / 日時ID: 20261229020500';
    const result = maskSensitiveText(input, DEFAULT_MASK_OPTIONS, 'categoryTag');

    expect(result.counts.creditCard).toBe(1);
    expect(result.maskedText).toBe(
      'カード: [カード番号] / 非該当: 4111-1111-1111-1112 / 日時ID: 20261229020500',
    );
  });

  it('detects API keys, Bearer tokens, and IPv4 addresses', () => {
    const input =
      'Authorization: Bearer abcdef1234567890xyz\nkey=sk_live_1234567890abcdef1234\nhost=192.168.10.25';
    const result = maskSensitiveText(input, DEFAULT_MASK_OPTIONS, 'numberedTag');

    expect(result.counts.apiKey).toBe(2);
    expect(result.counts.ipv4).toBe(1);
    expect(result.maskedText).toBe(
      'Authorization: [SECRET_1]\nkey=[SECRET_2]\nhost=[IP_1]',
    );
  });

  it('masks custom words longest-first and supports case-insensitive toggle', () => {
    const words = parseCustomWords('株式会社サンプル, サンプル, Project-Alpha');
    expect(words).toEqual(['Project-Alpha', '株式会社サンプル', 'サンプル']);

    const input = '株式会社サンプルの project-alpha 案件でサンプル社と連携';
    const ciResult = maskSensitiveText(
      input,
      {
        ...DEFAULT_MASK_OPTIONS,
        customWords: 'サンプル, 株式会社サンプル\nProject-Alpha',
        ignoreCaseCustom: true,
      },
      'bullets',
    );
    expect(ciResult.counts.custom).toBe(3);
    expect(ciResult.maskedText).toBe('●●●●●●●●の ●●●●●●●●●●●● 案件で●●●●社と連携');

    const csResult = maskSensitiveText(
      input,
      {
        ...DEFAULT_MASK_OPTIONS,
        customWords: 'Project-Alpha',
        ignoreCaseCustom: false,
      },
      'categoryTag',
    );
    expect(csResult.counts.custom).toBe(0);
    expect(csResult.maskedText).toBe(input);
  });

  it('strips trailing Japanese/English punctuation when URL masking is enabled', () => {
    const input = '詳細は https://example.com/private/token?a=1。確認してください。';
    const disabled = maskSensitiveText(input, { ...DEFAULT_MASK_OPTIONS, url: false }, 'categoryTag');
    expect(disabled.counts.url).toBe(0);

    const enabled = maskSensitiveText(input, { ...DEFAULT_MASK_OPTIONS, url: true }, 'categoryTag');
    expect(enabled.counts.url).toBe(1);
    expect(enabled.maskedText).toBe('詳細は [URL]。確認してください。');
  });

  it('does not misclassify dates or postal codes as phone numbers', () => {
    const input = '日付: 2026-12-29 / 郵便: 100-0001 / 携帯: 09012345678';
    const result = maskSensitiveText(input, DEFAULT_MASK_OPTIONS, 'categoryTag');

    expect(result.counts.postalCode).toBe(1);
    expect(result.counts.phone).toBe(1);
    expect(result.maskedText).toBe('日付: 2026-12-29 / 郵便: [郵便番号] / 携帯: [電話番号]');
  });
});
