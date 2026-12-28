export interface EvolutionCountdown {
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
  nextRunLabel: string;
  progressPercent: number;
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const TARGET_HOUR_JST = 2;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Computes exact remaining time until the next 02:00:00 Asia/Tokyo (JST)
 * using pure UTC+9 offset arithmetic so results are identical in every timezone.
 */
export function getNextEvolutionCountdown(now: Date = new Date()): EvolutionCountdown {
  const jstNowMs = now.getTime() + JST_OFFSET_MS;
  const jstDate = new Date(jstNowMs);

  const targetYear = jstDate.getUTCFullYear();
  const targetMonth = jstDate.getUTCMonth();
  const targetDay = jstDate.getUTCDate();

  let targetJstMs = Date.UTC(targetYear, targetMonth, targetDay, TARGET_HOUR_JST, 0, 0, 0);
  const isToday = jstNowMs < targetJstMs;

  if (!isToday) {
    targetJstMs += DAY_MS;
  }

  const diffMs = Math.max(0, targetJstMs - jstNowMs);
  const totalSeconds = Math.ceil(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const elapsedMs = DAY_MS - diffMs;
  const progressPercent = Math.min(100, Math.max(0, Math.round((elapsedMs / DAY_MS) * 100)));

  return {
    hours,
    minutes,
    seconds,
    formatted: `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`,
    nextRunLabel: isToday ? '今日 02:00 JST' : '明日 02:00 JST',
    progressPercent,
  };
}
