import { describe, expect, it } from 'vitest';
import {
  type OshiProfile,
  type OshiScheduleItem,
  addDaysYmd,
  buildSampleOshiCalendarState,
  diffDaysYmd,
  generateIcsContent,
  getDueReminders,
  getMonthCalendarCells,
  getRemainingBadge,
  parseImportedStateJson,
  parseOfficialAnnouncementText,
  parseYmd,
} from './logic';

const SAMPLE_OSHIS: OshiProfile[] = [
  { id: 'oshi-1', name: '蒼井ミナト', color: 'blue', memo: '' },
  { id: 'oshi-2', name: '星野カノン', color: 'rose', memo: '' },
];

describe('oshi-calendar logic', () => {
  it('validates dates and handles calendar grid cells accurately', () => {
    expect(parseYmd('2026-02-29')).toBeNull();
    expect(parseYmd('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(diffDaysYmd('2026-12-31', '2026-12-30')).toBe(1);
    expect(addDaysYmd('2026-12-30', 3)).toBe('2027-01-02');

    const cells = getMonthCalendarCells(2026, 12);
    expect(cells.length).toBe(35);
    expect(cells[0]?.weekday).toBe(0);
    const inMonthCount = cells.filter((c) => c.inCurrentMonth).length;
    expect(inMonthCount).toBe(31);
  });

  it('parses multi-line official announcement text into structured schedule drafts', () => {
    const pasted = `
蒼井ミナト 年末年始スケジュールまとめ
・12月30日(水) 21:00 テレビ朝日「ミュージックフェス」生出演 https://example.com/tv
・1/5 18:00 星野カノン 春ツアーFC先行チケット申込締切
・２０２７年１月１０日 ２５：３０ J-WAVE ラジオ特番放送
・1月15日 週刊カルチャー 表紙発売
`;
    const drafts = parseOfficialAnnouncementText(pasted, SAMPLE_OSHIS, '2026-12-30');
    expect(drafts).toHaveLength(4);

    expect(drafts[0]).toMatchObject({
      oshiId: 'oshi-1',
      date: '2026-12-30',
      time: '21:00',
      category: 'tv',
      isDeadline: false,
      memo: 'https://example.com/tv',
    });
    expect(drafts[0]?.title).toContain('ミュージックフェス');

    expect(drafts[1]).toMatchObject({
      oshiId: 'oshi-2',
      date: '2027-01-05',
      time: '18:00',
      category: 'ticket',
      isDeadline: true,
      remindBefore: '1-day',
    });

    expect(drafts[2]).toMatchObject({
      oshiId: 'oshi-1',
      date: '2027-01-10',
      time: '01:30',
      category: 'radio',
    });

    expect(drafts[3]).toMatchObject({
      oshiId: 'oshi-1',
      date: '2027-01-15',
      time: '',
      category: 'magazine',
    });
  });

  it('computes due reminders and remaining day badges', () => {
    const sample = buildSampleOshiCalendarState('2026-12-30');
    const due = getDueReminders(sample.items, '2026-12-30');
    // sample-1 (today, same-day), sample-2 (+1d, 3-days), sample-3 (+3d, 3-days) are due
    expect(due.map((item) => item.id)).toEqual(['sample-1', 'sample-2', 'sample-3']);

    const deadlineToday: OshiScheduleItem = {
      ...sample.items[1]!,
      date: '2026-12-30',
    };
    expect(getRemainingBadge(deadlineToday, '2026-12-30')).toEqual({
      label: '本日締切',
      tone: 'danger',
      daysDiff: 0,
    });

    const completedItem: OshiScheduleItem = {
      ...sample.items[0]!,
      completed: true,
    };
    expect(getRemainingBadge(completedItem, '2026-12-30').label).toBe('完了');
  });

  it('generates valid RFC 5545 iCalendar (.ics) content with escaping and VALARM', () => {
    const items: OshiScheduleItem[] = [
      {
        id: 'ev-1',
        oshiId: 'oshi-1',
        title: '年末カウントダウン, 特別ライブ;東京',
        category: 'event',
        date: '2026-12-31',
        time: '23:30',
        isDeadline: false,
        remindBefore: '1-day',
        memo: '持ち物:\nペンライト',
        completed: false,
        createdAt: '2026-12-30',
      },
      {
        id: 'ev-2',
        oshiId: 'oshi-2',
        title: '雑誌発売日',
        category: 'magazine',
        date: '2027-01-05',
        time: '',
        isDeadline: false,
        remindBefore: 'same-day',
        memo: '',
        completed: true,
        createdAt: '2026-12-30',
      },
    ];

    const ics = generateIcsContent(items, SAMPLE_OSHIS);
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('DTSTART:20261231T233000\r\n');
    expect(ics).toContain('DTEND:20270101T003000\r\n');
    expect(ics).toContain('SUMMARY:[蒼井ミナト] 年末カウントダウン\\, 特別ライブ\\;東京\r\n');
    expect(ics).toContain('TRIGGER:-P1D\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270105\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20270106\r\n');
    // Completed item ev-2 should not emit a second VALARM
    expect(ics.match(/BEGIN:VALARM/g)?.length).toBe(1);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('validates and restores JSON backups safely', () => {
    const sample = buildSampleOshiCalendarState('2026-12-30');
    const serialized = JSON.stringify(sample);
    const restored = parseImportedStateJson(serialized);
    expect(restored).not.toBeNull();
    expect(restored?.oshis).toHaveLength(2);
    expect(restored?.items).toHaveLength(5);

    expect(parseImportedStateJson('{invalid')).toBeNull();
    expect(parseImportedStateJson(JSON.stringify({ oshis: [], items: [] }))).toBeNull();
  });
});
