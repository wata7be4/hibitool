import { describe, expect, it } from 'vitest';
import { toGoogleFormEmbedUrl } from './feedback';

describe('feedback embed URL conversion', () => {
  it('adds embedded=true and strips usp query parameter', () => {
    const result = toGoogleFormEmbedUrl(
      'https://docs.google.com/forms/d/e/1FAIpQLScExample/viewform?usp=sf_link',
    );
    expect(result.error).toBeUndefined();
    expect(result.embedUrl).toBe(
      'https://docs.google.com/forms/d/e/1FAIpQLScExample/viewform?embedded=true',
    );
  });

  it('keeps URLs that already have embedded=true valid', () => {
    const url = 'https://docs.google.com/forms/d/e/1FAIpQLScExample/viewform?embedded=true';
    expect(toGoogleFormEmbedUrl(url).embedUrl).toBe(url);
  });

  it('rejects forms.gle short links with helpful guidance', () => {
    const result = toGoogleFormEmbedUrl('https://forms.gle/abc123');
    expect(result.embedUrl).toBeNull();
    expect(result.error).toContain('forms.gle');
  });

  it('rejects non-HTTPS and non-Google-Forms URLs', () => {
    expect(toGoogleFormEmbedUrl('http://docs.google.com/forms/d/e/x/viewform').embedUrl).toBeNull();
    expect(toGoogleFormEmbedUrl('https://example.com/form').embedUrl).toBeNull();
  });

  it('returns null without error for empty string', () => {
    expect(toGoogleFormEmbedUrl('   ')).toEqual({ embedUrl: null });
  });
});
