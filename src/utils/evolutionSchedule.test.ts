import { describe, expect, it } from 'vitest';
import { getNextEvolutionCountdown } from './evolutionSchedule';

describe('evolutionSchedule', () => {
  it('targets today 02:00 JST when current JST time is before 02:00', () => {
    // 2026-12-28 00:30:00 JST === 2026-12-27 15:30:00 UTC
    const now = new Date('2026-12-27T15:30:00Z');
    const result = getNextEvolutionCountdown(now);
    expect(result.nextRunLabel).toBe('今日 02:00 JST');
    expect(result.formatted).toBe('01:30:00');
  });

  it('targets tomorrow 02:00 JST at exactly 02:00 JST', () => {
    // 2026-12-28 02:00:00 JST === 2026-12-27 17:00:00 UTC
    const now = new Date('2026-12-27T17:00:00Z');
    const result = getNextEvolutionCountdown(now);
    expect(result.nextRunLabel).toBe('明日 02:00 JST');
    expect(result.formatted).toBe('24:00:00');
  });

  it('handles year rollover cleanly when JST is 2026-12-31 23:15:30', () => {
    // 2026-12-31 23:15:30 JST === 2026-12-31 14:15:30 UTC
    const now = new Date('2026-12-31T14:15:30Z');
    const result = getNextEvolutionCountdown(now);
    expect(result.nextRunLabel).toBe('明日 02:00 JST');
    expect(result.formatted).toBe('02:44:30');
  });
});
