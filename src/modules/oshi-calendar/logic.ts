export type OshiCategory = 'tv' | 'radio' | 'magazine' | 'event' | 'ticket' | 'other';

export type RemindTiming = 'none' | 'same-day' | '1-day' | '3-days' | '7-days';

export type OshiColorToken = 'emerald' | 'blue' | 'purple' | 'amber' | 'rose' | 'teal';

export interface OshiProfile {
  id: string;
  name: string;
  color: OshiColorToken;
  memo: string;
}

export interface OshiScheduleItem {
  id: string;
  oshiId: string;
  title: string;
  category: OshiCategory;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM or ''
  isDeadline: boolean;
  remindBefore: RemindTiming;
  memo: string;
  completed: boolean;
  createdAt: string;
}

export interface OshiCalendarState {
  oshis: OshiProfile[];
  items: OshiScheduleItem[];
}

export interface ParsedAnnouncementDraft {
  tempId: string;
  oshiId: string;
  title: string;
  category: OshiCategory;
  date: string;
  time: string;
  isDeadline: boolean;
  remindBefore: RemindTiming;
  memo: string;
  sourceLine: string;
}

export interface CalendarCell {
  ymd: string;
  day: number;
  inCurrentMonth: boolean;
  weekday: number; // 0 (Sun) - 6 (Sat)
}

export interface RemainingBadge {
  label: string;
  tone: 'danger' | 'warn' | 'accent' | 'muted';
  daysDiff: number;
}

export const CATEGORY_META: Record<OshiCategory, { label: string; shortLabel: string }> = {
  tv: { label: 'テレビ出演', shortLabel: 'TV' },
  radio: { label: 'ラジオ出演', shortLabel: 'ラジオ' },
  magazine: { label: '雑誌・書籍', shortLabel: '雑誌' },
  event: { label: 'ライブ・イベント', shortLabel: 'イベント' },
  ticket: { label: 'チケット・申込', shortLabel: 'チケット' },
  other: { label: '配信・その他', shortLabel: 'その他' },
};

export const CATEGORY_ORDER: readonly OshiCategory[] = [
  'tv',
  'radio',
  'magazine',
  'event',
  'ticket',
  'other',
];

export const REMIND_META: Record<RemindTiming, { label: string; daysBefore: number | null }> = {
  none: { label: '通知なし', daysBefore: null },
  'same-day': { label: '当日にお知らせ', daysBefore: 0 },
  '1-day': { label: '前日からお知らせ', daysBefore: 1 },
  '3-days': { label: '3日前からお知らせ', daysBefore: 3 },
  '7-days': { label: '7日前からお知らせ', daysBefore: 7 },
};

export const OSHI_COLOR_META: Record<OshiColorToken, { label: string }> = {
  emerald: { label: 'エメラルド' },
  blue: { label: 'ブルー' },
  purple: { label: 'パープル' },
  amber: { label: 'アンバー' },
  rose: { label: 'ローズ' },
  teal: { label: 'ティール' },
};

export const OSHI_COLOR_TOKENS: readonly OshiColorToken[] = [
  'rose',
  'blue',
  'purple',
  'amber',
  'emerald',
  'teal',
];

export function formatYmd(year: number, month1Based: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month1Based).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function getTodayYmd(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  return formatYmd(y, m, d);
}

export function diffDaysYmd(targetYmd: string, baseYmd: string): number {
  const target = parseYmd(targetYmd);
  const base = parseYmd(baseYmd);
  if (!target || !base) return 0;
  const tUtc = Date.UTC(target.year, target.month - 1, target.day);
  const bUtc = Date.UTC(base.year, base.month - 1, base.day);
  return Math.round((tUtc - bUtc) / 86_400_000);
}

export function addDaysYmd(ymd: string, deltaDays: number): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return ymd;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function shiftYearMonth(
  year: number,
  month1Based: number,
  deltaMonths: number,
): { year: number; month: number } {
  const dt = new Date(Date.UTC(year, month1Based - 1 + deltaMonths, 1));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
  };
}

export function getMonthCalendarCells(year: number, month1Based: number): CalendarCell[] {
  const firstDay = new Date(Date.UTC(year, month1Based - 1, 1));
  const startWeekday = firstDay.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const totalCells = startWeekday + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dt = new Date(Date.UTC(year, month1Based - 1, 1 - startWeekday + i));
    const cellYear = dt.getUTCFullYear();
    const cellMonth = dt.getUTCMonth() + 1;
    const cellDay = dt.getUTCDate();
    cells.push({
      ymd: formatYmd(cellYear, cellMonth, cellDay),
      day: cellDay,
      inCurrentMonth: cellYear === year && cellMonth === month1Based,
      weekday: dt.getUTCDay(),
    });
  }
  return cells;
}

export function sortScheduleItems(items: readonly OshiScheduleItem[]): OshiScheduleItem[] {
  return [...items].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const timeA = a.time || '99:99';
    const timeB = b.time || '99:99';
    if (timeA !== timeB) return timeA.localeCompare(timeB);
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return a.title.localeCompare(b.title, 'ja');
  });
}

export function getRemainingBadge(item: OshiScheduleItem, todayYmd: string): RemainingBadge {
  const diff = diffDaysYmd(item.date, todayYmd);
  if (item.completed) {
    return { label: '完了', tone: 'muted', daysDiff: diff };
  }
  if (diff < 0) {
    return {
      label: item.isDeadline ? '締切過ぎ' : `${Math.abs(diff)}日前`,
      tone: item.isDeadline ? 'danger' : 'muted',
      daysDiff: diff,
    };
  }
  if (diff === 0) {
    return {
      label: item.isDeadline ? '本日締切' : '今日',
      tone: 'danger',
      daysDiff: 0,
    };
  }
  if (diff === 1) {
    return {
      label: item.isDeadline ? '明日締切' : '明日',
      tone: 'warn',
      daysDiff: 1,
    };
  }
  if (diff <= 3) {
    return {
      label: `あと${diff}日`,
      tone: 'warn',
      daysDiff: diff,
    };
  }
  if (diff <= 7) {
    return {
      label: `あと${diff}日`,
      tone: 'accent',
      daysDiff: diff,
    };
  }
  return {
    label: `あと${diff}日`,
    tone: 'muted',
    daysDiff: diff,
  };
}

export function getDueReminders(
  items: readonly OshiScheduleItem[],
  todayYmd: string,
): OshiScheduleItem[] {
  const due = items.filter((item) => {
    if (item.completed) return false;
    const daysBefore = REMIND_META[item.remindBefore].daysBefore;
    if (daysBefore === null) return false;
    const diff = diffDaysYmd(item.date, todayYmd);
    return diff >= 0 && diff <= daysBefore;
  });
  return sortScheduleItems(due);
}

function normalizeFullWidth(input: string): string {
  return input
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ':')
    .replace(/／/g, '/')
    .replace(/[〜～]/g, '~');
}

export function inferCategoryFromText(text: string): OshiCategory {
  const withoutUrls = text.replace(/https?:\/\/\S+/gi, ' ');
  const lower = withoutUrls.toLowerCase();
  if (
    /(チケット|先行|抽選|当落|発券|受付|申込|申し込み|締切|〆切|一般発売|リセール|プレオーダー|fc先行)/.test(
      lower,
    )
  ) {
    return 'ticket';
  }
  if (/(ラジオ|radiko|\bfm\b|\bam\b|オールナイトニッポン|文化放送|ニッポン放送|j-wave|tokyo\s*fm)/.test(lower)) {
    return 'radio';
  }
  if (/(テレビ|\btv\b|放送|nhk|日テレ|tbs|フジ|テレ朝|テレ東|ドラマ|音楽番組|mステ|cdtv|紅白)/.test(lower)) {
    return 'tv';
  }
  if (/(雑誌|表紙|掲載|写真集|書籍|ムック|週刊|月刊|インタビュー誌|発売号)/.test(lower)) {
    return 'magazine';
  }
  if (/(ライブ|コンサート|ツアー|イベント|公演|ファンミ|フェス|リリイベ|握手会|舞台|生誕祭)/.test(lower)) {
    return 'event';
  }
  return 'other';
}

export function detectDeadlineFromText(text: string): boolean {
  return /(締切|〆切|締切り|まで|当落|受付終了|申込終了|応募終了|入金期限|支払期限)/.test(text);
}

function inferYearForMonthDay(
  month: number,
  day: number,
  referenceYmd: string,
): string | null {
  const ref = parseYmd(referenceYmd);
  if (!ref) return null;
  // If reference is Nov/Dec and announced date is Jan/Feb/Mar, assume next year
  let year = ref.year;
  if (ref.month >= 11 && month <= 3) {
    year += 1;
  } else if (ref.month <= 2 && month >= 11) {
    year -= 1;
  }
  const candidate = formatYmd(year, month, day);
  return parseYmd(candidate) ? candidate : null;
}

function extractDateFromLine(
  normalizedLine: string,
  referenceYmd: string,
): { ymd: string; matchedText: string } | null {
  const fullMatch = /(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})\s*日?/.exec(
    normalizedLine,
  );
  if (fullMatch) {
    const candidate = formatYmd(
      Number(fullMatch[1]),
      Number(fullMatch[2]),
      Number(fullMatch[3]),
    );
    if (parseYmd(candidate)) {
      return { ymd: candidate, matchedText: fullMatch[0] };
    }
  }

  const mdKanjiMatch = /(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(normalizedLine);
  if (mdKanjiMatch) {
    const ymd = inferYearForMonthDay(
      Number(mdKanjiMatch[1]),
      Number(mdKanjiMatch[2]),
      referenceYmd,
    );
    if (ymd) {
      return { ymd, matchedText: mdKanjiMatch[0] };
    }
  }

  const mdSlashMatch = /(?:^|[\s([【・\-*•■◆▼▶▷★☆])(\d{1,2})\/(\d{1,2})(?=[\s()（）\]】・,]|$)/.exec(
    normalizedLine,
  );
  if (mdSlashMatch) {
    const ymd = inferYearForMonthDay(
      Number(mdSlashMatch[1]),
      Number(mdSlashMatch[2]),
      referenceYmd,
    );
    if (ymd) {
      return { ymd, matchedText: `${mdSlashMatch[1]}/${mdSlashMatch[2]}` };
    }
  }

  return null;
}

function extractTimeFromLine(normalizedLine: string): { time: string; matchedText: string } | null {
  const colonMatch = /\b(\d{1,2}):(\d{2})\b/.exec(normalizedLine);
  if (colonMatch) {
    const h = Number(colonMatch[1]);
    const m = Number(colonMatch[2]);
    if (h >= 0 && h <= 29 && m >= 0 && m <= 59) {
      // Handle late-night TV notation like 25:30 -> clamp display to valid 00-23 or keep normalized
      const normalizedHour = h >= 24 ? h - 24 : h;
      return {
        time: `${String(normalizedHour).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
        matchedText: colonMatch[0],
      };
    }
  }

  const jpMatch = /(\d{1,2})時(?:(\d{1,2})分)?/.exec(normalizedLine);
  if (jpMatch) {
    const h = Number(jpMatch[1]);
    const m = jpMatch[2] ? Number(jpMatch[2]) : 0;
    if (h >= 0 && h <= 29 && m >= 0 && m <= 59) {
      const normalizedHour = h >= 24 ? h - 24 : h;
      return {
        time: `${String(normalizedHour).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
        matchedText: jpMatch[0],
      };
    }
  }

  return null;
}

function matchOshiId(
  line: string,
  globalOshiId: string | null,
  oshis: readonly OshiProfile[],
): string {
  const lower = line.toLowerCase();
  for (const oshi of oshis) {
    const name = oshi.name.trim();
    if (name && lower.includes(name.toLowerCase())) {
      return oshi.id;
    }
  }
  return globalOshiId ?? oshis[0]?.id ?? '';
}

function cleanAnnouncementTitle(
  rawLine: string,
  dateToken: string,
  timeToken: string | null,
  urls: readonly string[],
): string {
  let cleaned = rawLine;
  for (const url of urls) {
    cleaned = cleaned.replace(url, ' ');
  }
  cleaned = cleaned.replace(dateToken, ' ');
  if (timeToken) {
    cleaned = cleaned.replace(timeToken, ' ');
  }
  // Strip weekday wrappers left behind like (火), （水）, ・, leading bullets
  cleaned = cleaned
    .replace(/[(（]\s*[月火水木金土日祝]\s*[)）]/g, ' ')
    .replace(/^[\s・\-*•■◆▼▶▷★☆【】[\]]+/, '')
    .replace(/^\s*[:：~〜\-/]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return rawLine.trim().slice(0, 80);
  }
  return cleaned.slice(0, 100);
}

/**
 * Parses pasted official announcement text (SNS posts, fan club newsletters, press releases)
 * completely locally without any network access.
 */
export function parseOfficialAnnouncementText(
  rawText: string,
  oshis: readonly OshiProfile[],
  referenceDateYmd: string,
): ParsedAnnouncementDraft[] {
  const normalized = normalizeFullWidth(rawText);
  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) return [];

  // Detect if the pasted text as a whole mentions a single oshi in the header
  let globalOshiId: string | null = null;
  for (const line of lines.slice(0, 3)) {
    const matched = oshis.find((o) => {
      const name = o.name.trim();
      return name.length > 0 && line.toLowerCase().includes(name.toLowerCase());
    });
    if (matched) {
      globalOshiId = matched.id;
      break;
    }
  }

  const drafts: ParsedAnnouncementDraft[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const dateHit = extractDateFromLine(line, referenceDateYmd);
    if (!dateHit) {
      // Attach trailing URL or short venue/note line to the previous draft
      if (drafts.length > 0 && (/^https?:\/\//i.test(line) || /^(場所|会場|放送局|媒体|URL)[:：]/.test(line))) {
        const prev = drafts[drafts.length - 1];
        prev.memo = prev.memo ? `${prev.memo}\n${line}` : line;
      }
      continue;
    }

    const timeHit = extractTimeFromLine(line);
    const urls = line.match(/https?:\/\/[^\s)）」』>]+/gi) ?? [];
    const category = inferCategoryFromText(line);
    const isDeadline = detectDeadlineFromText(line);
    const oshiId = matchOshiId(line, globalOshiId, oshis);
    const title = cleanAnnouncementTitle(
      line,
      dateHit.matchedText,
      timeHit?.matchedText ?? null,
      urls,
    );
    const remindBefore: RemindTiming =
      isDeadline || category === 'ticket' || category === 'event' ? '1-day' : 'same-day';

    drafts.push({
      tempId: `draft-${i}-${dateHit.ymd}`,
      oshiId,
      title,
      category,
      date: dateHit.ymd,
      time: timeHit?.time ?? '',
      isDeadline,
      remindBefore,
      memo: urls.join('\n'),
      sourceLine: line,
    });
  }

  return drafts;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsDateCompact(ymd: string): string {
  return ymd.replace(/-/g, '');
}

function computeIcsEndDateTime(ymd: string, hhmm: string): { date: string; time: string } {
  const [hStr, mStr] = hhmm.split(':');
  const hour = Number(hStr);
  const minute = Number(mStr);
  const endHour = hour + 1;
  if (endHour < 24) {
    return {
      date: ymd,
      time: `${String(endHour).padStart(2, '0')}${String(minute).padStart(2, '0')}00`,
    };
  }
  return {
    date: addDaysYmd(ymd, 1),
    time: `${String(endHour - 24).padStart(2, '0')}${String(minute).padStart(2, '0')}00`,
  };
}

function remindTimingToIcsTrigger(timing: RemindTiming): string | null {
  switch (timing) {
    case 'same-day':
      return '-PT30M';
    case '1-day':
      return '-P1D';
    case '3-days':
      return '-P3D';
    case '7-days':
      return '-P7D';
    case 'none':
      return null;
  }
}

export function generateIcsContent(
  items: readonly OshiScheduleItem[],
  oshis: readonly OshiProfile[],
): string {
  const oshiMap = new Map(oshis.map((o) => [o.id, o]));
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//hibitool//Oshi Calendar//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  const dtStamp = '20261230T000000Z';

  for (const item of items) {
    if (!parseYmd(item.date)) continue;
    const oshi = oshiMap.get(item.oshiId);
    const summaryPrefix = oshi ? `[${oshi.name}] ` : '';
    const summary = `${summaryPrefix}${item.title}${item.isDeadline ? '（締切）' : ''}`;
    const catLabel = CATEGORY_META[item.category].label;
    const descParts = [`種別: ${catLabel}`];
    if (item.isDeadline) descParts.push('区分: 締切・申込期限');
    if (item.memo.trim()) descParts.push(item.memo.trim());

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${item.id}@hibitool.local`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (/^\d{2}:\d{2}$/.test(item.time)) {
      const startTime = item.time.replace(':', '') + '00';
      const end = computeIcsEndDateTime(item.date, item.time);
      lines.push(`DTSTART:${formatIcsDateCompact(item.date)}T${startTime}`);
      lines.push(`DTEND:${formatIcsDateCompact(end.date)}T${end.time}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDateCompact(item.date)}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsDateCompact(addDaysYmd(item.date, 1))}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`CATEGORIES:${escapeIcsText(catLabel)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);

    const trigger = remindTimingToIcsTrigger(item.remindBefore);
    if (trigger && !item.completed) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(summary)}`);
      lines.push(`TRIGGER:${trigger}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

const VALID_CATEGORIES = new Set<string>(CATEGORY_ORDER);
const VALID_REMIND = new Set<string>(['none', 'same-day', '1-day', '3-days', '7-days']);
const VALID_COLORS = new Set<string>(OSHI_COLOR_TOKENS);

export function parseImportedStateJson(raw: string): OshiCalendarState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.oshis) || !Array.isArray(obj.items)) return null;

  const oshis: OshiProfile[] = [];
  const validOshiIds = new Set<string>();

  for (const entry of obj.oshis) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.name !== 'string') continue;
    const name = rec.name.trim().slice(0, 50);
    if (!name) continue;
    const color: OshiColorToken =
      typeof rec.color === 'string' && VALID_COLORS.has(rec.color)
        ? (rec.color as OshiColorToken)
        : 'emerald';
    const memo = typeof rec.memo === 'string' ? rec.memo.slice(0, 300) : '';
    oshis.push({ id: rec.id, name, color, memo });
    validOshiIds.add(rec.id);
  }

  if (oshis.length === 0) return null;

  const items: OshiScheduleItem[] = [];
  for (const entry of obj.items) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if (
      typeof rec.id !== 'string' ||
      typeof rec.title !== 'string' ||
      typeof rec.date !== 'string' ||
      !parseYmd(rec.date)
    ) {
      continue;
    }
    const title = rec.title.trim().slice(0, 140);
    if (!title) continue;
    const oshiId =
      typeof rec.oshiId === 'string' && validOshiIds.has(rec.oshiId)
        ? rec.oshiId
        : oshis[0].id;
    const category: OshiCategory =
      typeof rec.category === 'string' && VALID_CATEGORIES.has(rec.category)
        ? (rec.category as OshiCategory)
        : 'other';
    const time =
      typeof rec.time === 'string' && /^\d{2}:\d{2}$/.test(rec.time) ? rec.time : '';
    const remindBefore: RemindTiming =
      typeof rec.remindBefore === 'string' && VALID_REMIND.has(rec.remindBefore)
        ? (rec.remindBefore as RemindTiming)
        : '1-day';

    items.push({
      id: rec.id,
      oshiId,
      title,
      category,
      date: rec.date,
      time,
      isDeadline: Boolean(rec.isDeadline),
      remindBefore,
      memo: typeof rec.memo === 'string' ? rec.memo.slice(0, 500) : '',
      completed: Boolean(rec.completed),
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : rec.date,
    });
  }

  return { oshis, items };
}

export function buildSampleOshiCalendarState(todayYmd: string): OshiCalendarState {
  const oshis: OshiProfile[] = [
    { id: 'oshi-1', name: '蒼井ミナト', color: 'blue', memo: 'バンドボーカル・月1ラジオ' },
    { id: 'oshi-2', name: '星野カノン', color: 'rose', memo: '俳優・舞台中心' },
  ];

  const items: OshiScheduleItem[] = [
    {
      id: 'sample-1',
      oshiId: 'oshi-1',
      title: '深夜音楽番組「サウンドステージ」生出演',
      category: 'tv',
      date: todayYmd,
      time: '23:15',
      isDeadline: false,
      remindBefore: 'same-day',
      memo: '録画予約も忘れずに',
      completed: false,
      createdAt: todayYmd,
    },
    {
      id: 'sample-2',
      oshiId: 'oshi-2',
      title: '春ツアー FC先行チケット申込締切',
      category: 'ticket',
      date: addDaysYmd(todayYmd, 1),
      time: '18:00',
      isDeadline: true,
      remindBefore: '3-days',
      memo: '第2希望まで入力する',
      completed: false,
      createdAt: todayYmd,
    },
    {
      id: 'sample-3',
      oshiId: 'oshi-1',
      title: '週刊カルチャー誌 表紙＆ロングインタビュー発売',
      category: 'magazine',
      date: addDaysYmd(todayYmd, 3),
      time: '',
      isDeadline: false,
      remindBefore: '3-days',
      memo: '特装版ポストカード付き',
      completed: false,
      createdAt: todayYmd,
    },
    {
      id: 'sample-4',
      oshiId: 'oshi-2',
      title: 'レギュラーラジオ「金曜夜のひととき」ゲスト回',
      category: 'radio',
      date: addDaysYmd(todayYmd, 5),
      time: '21:00',
      isDeadline: false,
      remindBefore: '1-day',
      memo: '',
      completed: false,
      createdAt: todayYmd,
    },
    {
      id: 'sample-5',
      oshiId: 'oshi-1',
      title: 'アリーナワンマンライブ 東京公演',
      category: 'event',
      date: addDaysYmd(todayYmd, 12),
      time: '18:30',
      isDeadline: false,
      remindBefore: '7-days',
      memo: 'ペンライト電池確認',
      completed: false,
      createdAt: todayYmd,
    },
  ];

  return { oshis, items };
}
