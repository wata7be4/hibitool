import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_MAX_DETAIL,
  FEEDBACK_MAX_TITLE,
  validateFeedbackSubmission,
  validateGasEndpointUrl,
} from './feedback';

describe('feedback GAS endpoint and submission validation', () => {
  it('accepts valid deployed GAS Web App /exec URLs', () => {
    const url = 'https://script.google.com/macros/s/AKfycbx123456789/exec';
    expect(validateGasEndpointUrl(url)).toEqual({ endpointUrl: url });

    const multiAccount = 'https://script.google.com/macros/u/0/s/AKfycbx123456789/exec';
    expect(validateGasEndpointUrl(multiAccount)).toEqual({ endpointUrl: multiAccount });
  });

  it('rejects /dev test URLs, non-HTTPS, and non-GAS hosts', () => {
    expect(
      validateGasEndpointUrl('https://script.google.com/macros/s/AKfycbx123/dev').error,
    ).toContain('/dev');
    expect(
      validateGasEndpointUrl('http://script.google.com/macros/s/AKfycbx123/exec').endpointUrl,
    ).toBeNull();
    expect(validateGasEndpointUrl('https://example.com/exec').endpointUrl).toBeNull();
    expect(validateGasEndpointUrl('   ')).toEqual({ endpointUrl: null });
  });

  it('validates feedback form submission fields cleanly', () => {
    expect(
      validateFeedbackSubmission({
        category: '機能リクエスト',
        title: 'JSON整形ツール',
        detail: 'ブラウザ内で整形と検証ができると嬉しいです。',
      }),
    ).toEqual({ valid: true });

    expect(
      validateFeedbackSubmission({
        category: '機能リクエスト',
        title: '   ',
        detail: '詳細',
      }).valid,
    ).toBe(false);

    expect(
      validateFeedbackSubmission({
        category: '改善要望',
        title: 'あ'.repeat(FEEDBACK_MAX_TITLE + 1),
        detail: '詳細',
      }).valid,
    ).toBe(false);

    expect(
      validateFeedbackSubmission({
        category: '不具合報告',
        title: 'タイトル',
        detail: 'あ'.repeat(FEEDBACK_MAX_DETAIL + 1),
      }).valid,
    ).toBe(false);
  });
});
