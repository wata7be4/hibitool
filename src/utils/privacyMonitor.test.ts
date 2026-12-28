import { describe, expect, it } from 'vitest';
import { classifyResourceEntries } from './privacyMonitor';

describe('privacyMonitor', () => {
  it('classifies same-origin, data, and blob URLs as local', () => {
    const result = classifyResourceEntries(
      [
        { name: 'https://wata7be4.github.io/hibitool/assets/index.js', initiatorType: 'script' },
        { name: 'https://wata7be4.github.io/hibitool/evolution-log.json', initiatorType: 'fetch' },
        { name: 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E', initiatorType: 'img' },
        { name: 'blob:https://wata7be4.github.io/1234', initiatorType: 'img' },
      ],
      'https://wata7be4.github.io',
    );
    expect(result.totalCount).toBe(4);
    expect(result.localCount).toBe(4);
    expect(result.externalCount).toBe(0);
  });

  it('flags any external origin request accurately', () => {
    const result = classifyResourceEntries(
      [
        { name: 'http://127.0.0.1:4173/assets/index.css', initiatorType: 'link' },
        { name: 'https://analytics.example.com/collect', initiatorType: 'fetch' },
      ],
      'http://127.0.0.1:4173',
    );
    expect(result.localCount).toBe(1);
    expect(result.externalCount).toBe(1);
    expect(result.items[1]?.classification).toBe('external');
  });
});
