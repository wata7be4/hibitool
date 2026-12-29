import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  OSHI_COLOR_META,
  OSHI_COLOR_TOKENS,
  type OshiCalendarState,
  type OshiCategory,
  type OshiColorToken,
  type OshiProfile,
  type OshiScheduleItem,
  type ParsedAnnouncementDraft,
  REMIND_META,
  type RemindTiming,
  buildSampleOshiCalendarState,
  generateIcsContent,
  getDueReminders,
  getMonthCalendarCells,
  getRemainingBadge,
  getTodayYmd,
  parseImportedStateJson,
  parseOfficialAnnouncementText,
  parseYmd,
  shiftYearMonth,
  sortScheduleItems,
} from './logic';
import './styles.css';

const STORAGE_KEY = 'hibitool:oshi-calendar:v1';
const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

type EntryTab = 'manual' | 'parse' | 'backup';
type ViewTab = 'calendar' | 'list' | 'deadlines';

const SAMPLE_ANNOUNCEMENT_TEXT = `蒼井ミナト 年末年始・春ツアーお知らせ
・12月31日(木) 21:00 テレビ朝日「年越し音楽フェス」生出演 https://example.com/music
・1月6日(水) 18:00 春ツアー FC先行チケット申込締切
・1月12日(火) 25:00 J-WAVE「深夜ラジオリレー」ゲスト放送
・1月20日 週刊カルチャー 表紙・巻頭インタビュー発売`;

function createLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getDefaultState(): OshiCalendarState {
  return {
    oshis: [{ id: 'oshi-default', name: '推し1', color: 'rose', memo: '' }],
    items: [],
  };
}

function loadStoredState(): OshiCalendarState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = parseImportedStateJson(raw);
    return parsed ?? getDefaultState();
  } catch {
    return getDefaultState();
  }
}

function saveStoredState(state: OshiCalendarState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function OshiCalendarTool() {
  const oshiNameId = useId();
  const titleId = useId();
  const oshiSelectId = useId();
  const categorySelectId = useId();
  const dateInputId = useId();
  const timeInputId = useId();
  const remindSelectId = useId();
  const deadlineCheckId = useId();
  const memoInputId = useId();
  const parseInputId = useId();
  const filterCatId = useId();
  const showDoneId = useId();
  const importFileId = useId();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const todayYmd = useMemo(() => getTodayYmd(), []);
  const initialDateParts = useMemo(
    () => parseYmd(todayYmd) ?? { year: 2026, month: 12, day: 30 },
    [todayYmd],
  );

  const [state, setState] = useState<OshiCalendarState>(() => loadStoredState());
  const [selectedOshiFilter, setSelectedOshiFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | OshiCategory>('all');
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [viewTab, setViewTab] = useState<ViewTab>('calendar');
  const [entryTab, setEntryTab] = useState<EntryTab>('manual');

  // Calendar navigation & selected date
  const [viewYearMonth, setViewYearMonth] = useState<{ year: number; month: number }>({
    year: initialDateParts.year,
    month: initialDateParts.month,
  });
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);

  // Add oshi mini-form
  const [newOshiName, setNewOshiName] = useState('');
  const [newOshiColor, setNewOshiColor] = useState<OshiColorToken>('blue');

  // Manual schedule form
  const [formOshiId, setFormOshiId] = useState<string>(() => state.oshis[0]?.id ?? '');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<OshiCategory>('event');
  const [formDate, setFormDate] = useState(todayYmd);
  const [formTime, setFormTime] = useState('');
  const [formIsDeadline, setFormIsDeadline] = useState(false);
  const [formRemind, setFormRemind] = useState<RemindTiming>('1-day');
  const [formMemo, setFormMemo] = useState('');

  // Official announcement parser
  const [announcementText, setAnnouncementText] = useState('');
  const [drafts, setDrafts] = useState<ParsedAnnouncementDraft[]>([]);
  const [selectedDraftIds, setSelectedDraftIds] = useState<Record<string, boolean>>({});

  // Notification status & live status
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported',
  );
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    saveStoredState(state);
  }, [state]);

  // Keep formOshiId synchronized if oshi list changes
  useEffect(() => {
    if (!state.oshis.some((o) => o.id === formOshiId)) {
      setFormOshiId(state.oshis[0]?.id ?? '');
    }
    if (selectedOshiFilter !== 'all' && !state.oshis.some((o) => o.id === selectedOshiFilter)) {
      setSelectedOshiFilter('all');
    }
  }, [state.oshis, formOshiId, selectedOshiFilter]);

  const oshiMap = useMemo(
    () => new Map(state.oshis.map((oshi) => [oshi.id, oshi])),
    [state.oshis],
  );

  const filteredItems = useMemo(() => {
    const filtered = state.items.filter((item) => {
      if (selectedOshiFilter !== 'all' && item.oshiId !== selectedOshiFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!showCompleted && item.completed) return false;
      return true;
    });
    return sortScheduleItems(filtered);
  }, [state.items, selectedOshiFilter, categoryFilter, showCompleted]);

  const dueReminders = useMemo(
    () => getDueReminders(state.items, todayYmd),
    [state.items, todayYmd],
  );

  const summaryStats = useMemo(() => {
    const activeItems = state.items.filter((item) => !item.completed);
    const deadlineItems = activeItems.filter(
      (item) => item.isDeadline || item.category === 'ticket',
    );
    return {
      oshiCount: state.oshis.length,
      upcomingCount: activeItems.length,
      deadlineCount: deadlineItems.length,
      reminderCount: dueReminders.length,
    };
  }, [state.oshis.length, state.items, dueReminders.length]);

  const calendarCells = useMemo(
    () => getMonthCalendarCells(viewYearMonth.year, viewYearMonth.month),
    [viewYearMonth.year, viewYearMonth.month],
  );

  const itemsByDate = useMemo(() => {
    const map = new Map<string, OshiScheduleItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.date);
      if (list) list.push(item);
      else map.set(item.date, [item]);
    }
    return map;
  }, [filteredItems]);

  const selectedDateItems = useMemo(
    () => itemsByDate.get(selectedDate) ?? [],
    [itemsByDate, selectedDate],
  );

  const deadlineOnlyItems = useMemo(
    () => filteredItems.filter((item) => item.isDeadline || item.category === 'ticket'),
    [filteredItems],
  );

  function handleAddOshi(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newOshiName.trim();
    if (!trimmed) {
      setStatusMessage('推しの名前を入力してください。');
      return;
    }
    if (state.oshis.some((o) => o.name.toLowerCase() === trimmed.toLowerCase())) {
      setStatusMessage(`「${trimmed}」はすでに登録されています。`);
      return;
    }
    const created: OshiProfile = {
      id: createLocalId('oshi'),
      name: trimmed.slice(0, 50),
      color: newOshiColor,
      memo: '',
    };
    setState((prev) => ({
      ...prev,
      oshis: [...prev.oshis, created],
    }));
    setFormOshiId(created.id);
    setNewOshiName('');
    setStatusMessage(`推し「${created.name}」を追加しました。`);
  }

  function handleRemoveOshi(oshiId: string) {
    if (state.oshis.length <= 1) {
      setStatusMessage('最低1人の推しプロフィールの登録が必要です。');
      return;
    }
    const target = oshiMap.get(oshiId);
    const fallbackId = state.oshis.find((o) => o.id !== oshiId)?.id ?? '';
    setState((prev) => ({
      oshis: prev.oshis.filter((o) => o.id !== oshiId),
      items: prev.items.map((item) =>
        item.oshiId === oshiId ? { ...item, oshiId: fallbackId } : item,
      ),
    }));
    setStatusMessage(
      `「${target?.name ?? '推し'}」を削除しました（関連予定は別の推しへ引き継ぎました）。`,
    );
  }

  function handleAddSchedule(e: React.FormEvent) {
    e.preventDefault();
    const title = formTitle.trim();
    if (!title) {
      setStatusMessage('予定のタイトルを入力してください。');
      return;
    }
    if (!parseYmd(formDate)) {
      setStatusMessage('有効な日付を選択してください。');
      return;
    }
    const item: OshiScheduleItem = {
      id: createLocalId('ev'),
      oshiId: formOshiId || state.oshis[0]?.id || '',
      title: title.slice(0, 140),
      category: formCategory,
      date: formDate,
      time: /^\d{2}:\d{2}$/.test(formTime) ? formTime : '',
      isDeadline: formIsDeadline,
      remindBefore: formRemind,
      memo: formMemo.trim().slice(0, 500),
      completed: false,
      createdAt: todayYmd,
    };
    setState((prev) => ({
      ...prev,
      items: [...prev.items, item],
    }));
    const parts = parseYmd(formDate);
    if (parts) {
      setViewYearMonth({ year: parts.year, month: parts.month });
      setSelectedDate(formDate);
    }
    setFormTitle('');
    setFormTime('');
    setFormMemo('');
    setStatusMessage(`予定「${item.title}」をカレンダーに追加しました。`);
  }

  function handleToggleCompleted(itemId: string) {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item,
      ),
    }));
  }

  function handleDeleteItem(itemId: string) {
    const target = state.items.find((item) => item.id === itemId);
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== itemId),
    }));
    if (target) {
      setStatusMessage(`「${target.title}」を削除しました。`);
    }
  }

  function handleParseText() {
    if (!announcementText.trim()) {
      setStatusMessage('公式発表やSNSのお知らせ文章を貼り付けてください。');
      return;
    }
    const parsed = parseOfficialAnnouncementText(announcementText, state.oshis, todayYmd);
    setDrafts(parsed);
    const nextSelected: Record<string, boolean> = {};
    for (const d of parsed) {
      nextSelected[d.tempId] = true;
    }
    setSelectedDraftIds(nextSelected);
    if (parsed.length === 0) {
      setStatusMessage(
        '日付（例: 12月31日、1/6、2027-01-10）を含む行が見つかりませんでした。日付形式を含めてお試しください。',
      );
    } else {
      setStatusMessage(`${parsed.length}件の予定候補を端末内で自動抽出しました。`);
    }
  }

  function handleUpdateDraft(tempId: string, patch: Partial<ParsedAnnouncementDraft>) {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d)),
    );
  }

  function handleCommitDrafts() {
    const chosen = drafts.filter((d) => selectedDraftIds[d.tempId]);
    if (chosen.length === 0) {
      setStatusMessage('追加する予定候補を1件以上チェックしてください。');
      return;
    }
    const newItems: OshiScheduleItem[] = chosen.map((d) => ({
      id: createLocalId('ev'),
      oshiId: d.oshiId || state.oshis[0]?.id || '',
      title: d.title,
      category: d.category,
      date: d.date,
      time: d.time,
      isDeadline: d.isDeadline,
      remindBefore: d.remindBefore,
      memo: d.memo,
      completed: false,
      createdAt: todayYmd,
    }));
    setState((prev) => ({
      ...prev,
      items: [...prev.items, ...newItems],
    }));
    const firstParts = parseYmd(newItems[0]!.date);
    if (firstParts) {
      setViewYearMonth({ year: firstParts.year, month: firstParts.month });
      setSelectedDate(newItems[0]!.date);
    }
    setDrafts([]);
    setSelectedDraftIds({});
    setAnnouncementText('');
    setStatusMessage(`${newItems.length}件の予定をカレンダーに一括登録しました。`);
  }

  function handleLoadSampleData() {
    const sample = buildSampleOshiCalendarState(todayYmd);
    setState(sample);
    setSelectedOshiFilter('all');
    setCategoryFilter('all');
    setViewYearMonth({ year: initialDateParts.year, month: initialDateParts.month });
    setSelectedDate(todayYmd);
    setStatusMessage('サンプルの推し2人・予定5件を読み込みました（端末内のみ）。');
  }

  function handleExportIcs(targetItems: readonly OshiScheduleItem[], filename: string) {
    if (targetItems.length === 0) {
      setStatusMessage('書き出す予定がありません。');
      return;
    }
    const ics = generateIcsContent(targetItems, state.oshis);
    downloadTextFile(filename, ics, 'text/calendar;charset=utf-8');
    setStatusMessage(`${targetItems.length}件の予定を ${filename} として書き出しました。`);
  }

  function handleExportBackup() {
    const json = JSON.stringify(state, null, 2);
    downloadTextFile(`oshi-calendar-backup-${todayYmd}.json`, json, 'application/json;charset=utf-8');
    setStatusMessage('推し活データを JSON バックアップとして保存しました。');
  }

  function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const imported = parseImportedStateJson(content);
      if (!imported) {
        setStatusMessage('JSON ファイルの形式が正しくないため読み込めませんでした。');
        return;
      }
      setState(imported);
      setSelectedOshiFilter('all');
      setCategoryFilter('all');
      setStatusMessage(
        `バックアップを復元しました（推し ${imported.oshis.length}人・予定 ${imported.items.length}件）。`,
      );
    };
    reader.readAsText(file);
  }

  async function handleBrowserNotify() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      setStatusMessage(
        'このブラウザは Notification API に対応していません。下の「.ics カレンダー書き出し」を使うと端末のカレンダーアプリで通知を受け取れます。',
      );
      return;
    }

    let perm = window.Notification.permission;
    if (perm === 'default') {
      try {
        perm = await window.Notification.requestPermission();
        setNotifPermission(perm);
      } catch {
        setStatusMessage('通知許可の取得に失敗しました。');
        return;
      }
    }

    if (perm !== 'granted') {
      setNotifPermission(perm);
      setStatusMessage(
        'ブラウザ通知がブロックされています。サイト設定から通知を許可するか、.ics 書き出しをご利用ください。',
      );
      return;
    }

    if (dueReminders.length === 0) {
      new window.Notification('推し活情報カレンダー（通知テスト）', {
        body: '現在リマインド対象の予定はありません。予定のリマインド設定を変更すると通知されます。',
      });
      setStatusMessage('テスト通知を送信しました（完全ローカル処理）。');
      return;
    }

    const topLines = dueReminders.slice(0, 3).map((item) => {
      const badge = getRemainingBadge(item, todayYmd).label;
      const oshiName = oshiMap.get(item.oshiId)?.name ?? '';
      return `【${badge}】${oshiName ? `${oshiName} ` : ''}${item.title}`;
    });
    const extra = dueReminders.length > 3 ? `\nほか ${dueReminders.length - 3}件` : '';

    new window.Notification(`推し活リマインド（${dueReminders.length}件）`, {
      body: `${topLines.join('\n')}${extra}`,
    });
    setStatusMessage(`${dueReminders.length}件のリマインド通知を表示しました。`);
  }

  function renderScheduleCard(item: OshiScheduleItem) {
    const oshi = oshiMap.get(item.oshiId);
    const toneClass = `oshi-tone-${oshi?.color ?? 'emerald'}`;
    const remaining = getRemainingBadge(item, todayYmd);
    const remClass =
      remaining.tone === 'danger'
        ? 'oshi-badge-danger'
        : remaining.tone === 'warn'
          ? 'oshi-badge-warn'
          : remaining.tone === 'accent'
            ? 'oshi-badge-accent'
            : '';

    return (
      <article
        key={item.id}
        className={`oshi-schedule-card ${toneClass} ${item.completed ? 'is-completed' : ''}`}
      >
        <div className="oshi-schedule-top">
          <div className="oshi-badge-row">
            {oshi && (
              <span className="oshi-badge oshi-badge-oshi">
                <span className="oshi-dot" aria-hidden="true" />
                {oshi.name}
              </span>
            )}
            <span className="oshi-badge">{CATEGORY_META[item.category].label}</span>
            {item.isDeadline && <span className="oshi-badge oshi-badge-danger">締切</span>}
            <span className={`oshi-badge ${remClass} tabular-nums`}>{remaining.label}</span>
          </div>

          <div className="pill-row pill-row-start">
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={item.completed}
              onClick={() => handleToggleCompleted(item.id)}
            >
              {item.completed ? '未完了に戻す' : '完了'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-label={`${item.title} を .ics で書き出し`}
              onClick={() => handleExportIcs([item], `oshi-${item.date}.ics`)}
            >
              .ics
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-label={`${item.title} を削除`}
              onClick={() => handleDeleteItem(item.id)}
            >
              削除
            </button>
          </div>
        </div>

        <p className="oshi-schedule-title">{item.title}</p>

        <div className="oshi-schedule-meta tabular-nums">
          <span>
            日時: {item.date}
            {item.time ? ` ${item.time}` : '（終日）'}
          </span>
          <span>通知: {REMIND_META[item.remindBefore].label}</span>
        </div>

        {item.memo && <p className="oshi-schedule-memo">{item.memo}</p>}
      </article>
    );
  }

  return (
    <div className="stack-md">
      <p className="callout callout-safe">
        登録した推し情報・予定・貼り付けた公式発表テキストはすべてこのブラウザ内（
        <code>localStorage</code>）だけに保存され、外部サーバーへ送信・共有されることは一切ありません。
      </p>

      {/* Reminder banner */}
      <section className="oshi-reminder-box" aria-labelledby="oshi-reminder-heading">
        <div className="oshi-reminder-head">
          <h2 id="oshi-reminder-heading" className="oshi-reminder-title">
            見逃し・申し込み忘れリマインダー（{dueReminders.length}件）
          </h2>
          <div className="pill-row pill-row-start">
            <button type="button" className="btn btn-sm" onClick={() => void handleBrowserNotify()}>
              {notifPermission === 'granted' ? 'ブラウザ通知を出す' : 'ブラウザ通知を許可 / テスト'}
            </button>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() =>
                handleExportIcs(
                  filteredItems.filter((i) => !i.completed),
                  `oshi-schedule-${todayYmd}.ics`,
                )
              }
              disabled={filteredItems.filter((i) => !i.completed).length === 0}
            >
              標準カレンダー用 .ics 書き出し
            </button>
          </div>
        </div>

        {dueReminders.length === 0 ? (
          <p className="text-sm text-muted">
            現在リマインド通知期間に入っている未完了の予定はありません。予定の「事前通知設定」を登録するとここに自動表示されます。
          </p>
        ) : (
          <ul className="oshi-reminder-list">
            {dueReminders.slice(0, 5).map((item) => {
              const oshi = oshiMap.get(item.oshiId);
              const badge = getRemainingBadge(item, todayYmd);
              return (
                <li key={item.id} className="oshi-reminder-row">
                  <span
                    className={`oshi-badge ${badge.tone === 'danger' ? 'oshi-badge-danger' : 'oshi-badge-warn'} tabular-nums`}
                  >
                    {badge.label}
                  </span>
                  {oshi && (
                    <span className={`oshi-badge oshi-badge-oshi oshi-tone-${oshi.color}`}>
                      {oshi.name}
                    </span>
                  )}
                  <span className="tabular-nums">
                    {item.date}
                    {item.time ? ` ${item.time}` : ''}
                  </span>
                  <strong>{item.title}</strong>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Summary stats */}
      <div className="stats-grid" aria-label="推し活サマリー">
        <div className="stat-tile stat-primary">
          <span className="stat-label">登録中の推し</span>
          <span className="stat-value">{summaryStats.oshiCount}人</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">未完了の予定</span>
          <span className="stat-value">{summaryStats.upcomingCount}件</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">チケット・締切</span>
          <span className="stat-value">{summaryStats.deadlineCount}件</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">通知対象</span>
          <span className="stat-value">{summaryStats.reminderCount}件</span>
        </div>
      </div>

      {/* Oshi Roster & Filter */}
      <section className="oshi-roster-panel" aria-labelledby="oshi-roster-heading">
        <div className="breadcrumb-row">
          <h2 id="oshi-roster-heading" className="oshi-box-title">
            推しメンバー管理・絞り込み
          </h2>
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={handleLoadSampleData}
          >
            サンプルデータで試す
          </button>
        </div>

        <div className="oshi-chip-list" role="group" aria-label="推しで絞り込む">
          <button
            type="button"
            className="filter-chip"
            aria-pressed={selectedOshiFilter === 'all'}
            onClick={() => setSelectedOshiFilter('all')}
          >
            全員（{state.items.length}）
          </button>
          {state.oshis.map((oshi) => {
            const count = state.items.filter((i) => i.oshiId === oshi.id).length;
            return (
              <span key={oshi.id} className="pill-row pill-row-start" style={{ gap: '0.2rem' }}>
                <button
                  type="button"
                  className={`oshi-profile-chip oshi-tone-${oshi.color}`}
                  aria-pressed={selectedOshiFilter === oshi.id}
                  onClick={() =>
                    setSelectedOshiFilter((prev) => (prev === oshi.id ? 'all' : oshi.id))
                  }
                >
                  <span className="oshi-dot" aria-hidden="true" />
                  <span>
                    {oshi.name}（{count}）
                  </span>
                </button>
                {state.oshis.length > 1 && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ minBlockSize: '1.75rem', minInlineSize: '1.75rem', paddingInline: '0.3rem' }}
                    aria-label={`${oshi.name} を削除`}
                    title={`${oshi.name} を削除`}
                    onClick={() => handleRemoveOshi(oshi.id)}
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
        </div>

        <form className="oshi-add-oshi-form" onSubmit={handleAddOshi}>
          <div className="field" style={{ flex: '1 1 11rem', minInlineSize: 0 }}>
            <label htmlFor={oshiNameId} className="field-label">
              新しい推しを追加
            </label>
            <input
              id={oshiNameId}
              type="text"
              className="input"
              value={newOshiName}
              onChange={(e) => setNewOshiName(e.target.value)}
              placeholder="例: グループ名 / 推し名"
              maxLength={50}
            />
          </div>

          <div className="field">
            <span className="field-label">担当カラー</span>
            <div className="oshi-swatch-group" role="group" aria-label="推しの担当カラー">
              {OSHI_COLOR_TOKENS.map((token) => (
                <button
                  key={token}
                  type="button"
                  className={`oshi-swatch-btn oshi-tone-${token}`}
                  aria-label={OSHI_COLOR_META[token].label}
                  aria-pressed={newOshiColor === token}
                  onClick={() => setNewOshiColor(token)}
                >
                  {newOshiColor === token ? '✓' : ''}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" className="btn btn-sm">
            推しを登録
          </button>
        </form>
      </section>

      {/* Schedule Creation / Parsing / Backup */}
      <section className="oshi-box" aria-labelledby="oshi-entry-heading">
        <div className="breadcrumb-row">
          <h2 id="oshi-entry-heading" className="oshi-box-title">
            予定の登録・公式発表の自動まとめ
          </h2>
          <div className="mode-tabs" role="group" aria-label="登録方法の切り替え">
            <button
              type="button"
              className="mode-tab"
              aria-pressed={entryTab === 'manual'}
              onClick={() => setEntryTab('manual')}
            >
              手動入力
            </button>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={entryTab === 'parse'}
              onClick={() => setEntryTab('parse')}
            >
              公式文面を自動まとめ
            </button>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={entryTab === 'backup'}
              onClick={() => setEntryTab('backup')}
            >
              書き出し / 復元
            </button>
          </div>
        </div>

        {entryTab === 'manual' && (
          <form className="stack-sm" onSubmit={handleAddSchedule}>
            <div className="controls-grid">
              <div className="field">
                <label htmlFor={oshiSelectId} className="field-label">
                  対象の推し
                </label>
                <select
                  id={oshiSelectId}
                  className="select"
                  value={formOshiId}
                  onChange={(e) => setFormOshiId(e.target.value)}
                >
                  {state.oshis.map((oshi) => (
                    <option key={oshi.id} value={oshi.id}>
                      {oshi.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={categorySelectId} className="field-label">
                  ジャンル
                </label>
                <select
                  id={categorySelectId}
                  className="select"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as OshiCategory)}
                >
                  {CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={dateInputId} className="field-label">
                  日付
                </label>
                <input
                  id={dateInputId}
                  type="date"
                  className="input tabular-nums"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor={timeInputId} className="field-label">
                  時刻（任意）
                </label>
                <input
                  id={timeInputId}
                  type="time"
                  className="input tabular-nums"
                  value={formTime}
                  onChange={(e) => setFormTime(e.target.value)}
                />
              </div>
            </div>

            <div className="controls-grid">
              <div className="field" style={{ gridColumn: 'span 1' }}>
                <label htmlFor={titleId} className="field-label">
                  タイトル（番組名・公演名・チケット名など）
                </label>
                <input
                  id={titleId}
                  type="text"
                  className="input"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="例: 春ツアー FC先行抽選 申込締切"
                  maxLength={140}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor={remindSelectId} className="field-label">
                  リマインド通知タイミング
                </label>
                <select
                  id={remindSelectId}
                  className="select"
                  value={formRemind}
                  onChange={(e) => setFormRemind(e.target.value as RemindTiming)}
                >
                  {(Object.keys(REMIND_META) as RemindTiming[]).map((key) => (
                    <option key={key} value={key}>
                      {REMIND_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor={memoInputId} className="field-label">
                メモ・公式URL（任意）
              </label>
              <textarea
                id={memoInputId}
                className="textarea"
                style={{ minBlockSize: '4.2rem' }}
                value={formMemo}
                onChange={(e) => setFormMemo(e.target.value)}
                placeholder="会場、放送局、持ち物、応募ページURLの控えなど"
                maxLength={500}
              />
            </div>

            <div className="breadcrumb-row">
              <label htmlFor={deadlineCheckId} className="checkbox-label">
                <input
                  id={deadlineCheckId}
                  type="checkbox"
                  checked={formIsDeadline}
                  onChange={(e) => setFormIsDeadline(e.target.checked)}
                />
                <span>締切・申し込み期限として強調する</span>
              </label>

              <button type="submit" className="btn btn-primary btn-sm">
                カレンダーに追加
              </button>
            </div>
          </form>
        )}

        {entryTab === 'parse' && (
          <div className="stack-sm">
            <p className="field-hint">
              自分で検索して見つけた公式SNS・公式サイトのお知らせ文を貼り付けると、日付・時刻・出演種別・締切・推し名をブラウザ内だけで自動抽出して一覧化します。
            </p>
            <div className="field">
              <div className="field-header-row">
                <label htmlFor={parseInputId} className="field-label">
                  公式発表テキスト（複数行対応）
                </label>
                <button
                  type="button"
                  className="btn btn-subtle btn-sm"
                  onClick={() => {
                    setAnnouncementText(SAMPLE_ANNOUNCEMENT_TEXT);
                    setStatusMessage('公式発表のサンプル文章を入力しました。「自動解析」を押してください。');
                  }}
                >
                  サンプル文面を入力
                </button>
              </div>
              <textarea
                id={parseInputId}
                className="textarea"
                style={{ minBlockSize: '8.5rem' }}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="例:&#10;・1/10(日) 21:00 テレビ出演「〇〇」&#10;・1月15日 18:00 チケット先行申込締切"
              />
            </div>

            <div className="pill-row pill-row-start">
              <button type="button" className="btn btn-primary btn-sm" onClick={handleParseText}>
                テキストを自動解析してまとめる
              </button>
              {drafts.length > 0 && (
                <button type="button" className="btn btn-subtle btn-sm" onClick={handleCommitDrafts}>
                  選択した {drafts.filter((d) => selectedDraftIds[d.tempId]).length} 件を一括登録
                </button>
              )}
            </div>

            {drafts.length > 0 && (
              <div className="oshi-schedule-list" aria-label="抽出された予定候補">
                {drafts.map((draft) => (
                  <div key={draft.tempId} className="oshi-draft-card">
                    <div className="oshi-schedule-top">
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedDraftIds[draft.tempId])}
                          onChange={(e) =>
                            setSelectedDraftIds((prev) => ({
                              ...prev,
                              [draft.tempId]: e.target.checked,
                            }))
                          }
                        />
                        <strong>{draft.title}</strong>
                      </label>

                      <div className="oshi-badge-row">
                        <span className="oshi-badge tabular-nums">
                          {draft.date} {draft.time || '終日'}
                        </span>
                        {draft.isDeadline && (
                          <span className="oshi-badge oshi-badge-danger">締切</span>
                        )}
                      </div>
                    </div>

                    <div className="controls-grid">
                      <div className="field">
                        <label className="field-hint">
                          推し
                          <select
                            className="select"
                            value={draft.oshiId}
                            onChange={(e) =>
                              handleUpdateDraft(draft.tempId, { oshiId: e.target.value })
                            }
                          >
                            {state.oshis.map((oshi) => (
                              <option key={oshi.id} value={oshi.id}>
                                {oshi.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="field">
                        <label className="field-hint">
                          ジャンル
                          <select
                            className="select"
                            value={draft.category}
                            onChange={(e) =>
                              handleUpdateDraft(draft.tempId, {
                                category: e.target.value as OshiCategory,
                              })
                            }
                          >
                            {CATEGORY_ORDER.map((cat) => (
                              <option key={cat} value={cat}>
                                {CATEGORY_META[cat].label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {entryTab === 'backup' && (
          <div className="stack-sm">
            <p className="field-hint">
              端末の引っ越しやバックアップ用に JSON で保存・復元したり、標準カレンダーアプリ用の{' '}
              <code>.ics</code> ファイルを生成できます。
            </p>
            <div className="pill-row pill-row-start">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  handleExportIcs(filteredItems, `oshi-all-${todayYmd}.ics`)
                }
                disabled={filteredItems.length === 0}
              >
                表示中の予定を .ics 書き出し
              </button>
              <button type="button" className="btn btn-sm" onClick={handleExportBackup}>
                JSON バックアップ保存
              </button>
              <label htmlFor={importFileId} className="btn btn-sm">
                JSON から復元
                <input
                  id={importFileId}
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="visually-hidden"
                  onChange={handleImportBackup}
                />
              </label>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setState(getDefaultState());
                  setStatusMessage('登録データを初期化しました。');
                }}
              >
                すべて初期化
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Calendar / List View */}
      <section className="stack-md" aria-labelledby="oshi-view-heading">
        <div className="oshi-cal-toolbar">
          <div className="stack-sm" style={{ gap: '0.2rem' }}>
            <h2 id="oshi-view-heading" className="oshi-box-title">
              スケジュール確認（{filteredItems.length}件）
            </h2>
          </div>

          <div className="mode-tabs" role="group" aria-label="表示形式">
            <button
              type="button"
              className="mode-tab"
              aria-pressed={viewTab === 'calendar'}
              onClick={() => setViewTab('calendar')}
            >
              月間カレンダー
            </button>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={viewTab === 'list'}
              onClick={() => setViewTab('list')}
            >
              時系列リスト
            </button>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={viewTab === 'deadlines'}
              onClick={() => setViewTab('deadlines')}
            >
              チケット・締切
            </button>
          </div>
        </div>

        <div className="controls-row">
          <div className="field" style={{ minInlineSize: '11rem' }}>
            <label htmlFor={filterCatId} className="field-label">
              ジャンル絞り込み
            </label>
            <select
              id={filterCatId}
              className="select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | OshiCategory)}
            >
              <option value="all">すべてのジャンル</option>
              {CATEGORY_ORDER.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
          </div>

          <label htmlFor={showDoneId} className="checkbox-label" style={{ paddingBlockEnd: '0.45rem' }}>
            <input
              id={showDoneId}
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
            />
            <span>完了済みの予定も表示</span>
          </label>
        </div>

        {viewTab === 'calendar' && (
          <div className="oshi-cal-shell">
            <div className="oshi-cal-toolbar">
              <span className="oshi-cal-month-title">
                {viewYearMonth.year}年 {viewYearMonth.month}月
              </span>
              <div className="pill-row pill-row-start">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setViewYearMonth((prev) => shiftYearMonth(prev.year, prev.month, -1))
                  }
                >
                  ← 前月
                </button>
                <button
                  type="button"
                  className="btn btn-subtle btn-sm"
                  onClick={() => {
                    setViewYearMonth({
                      year: initialDateParts.year,
                      month: initialDateParts.month,
                    });
                    setSelectedDate(todayYmd);
                  }}
                >
                  今月
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setViewYearMonth((prev) => shiftYearMonth(prev.year, prev.month, 1))
                  }
                >
                  次月 →
                </button>
              </div>
            </div>

            <div className="oshi-cal-weekdays" aria-hidden="true">
              {WEEKDAY_LABELS.map((w, idx) => (
                <span
                  key={w}
                  className={`oshi-cal-weekday ${idx === 0 ? 'is-sun' : idx === 6 ? 'is-sat' : ''}`}
                >
                  {w}
                </span>
              ))}
            </div>

            <div className="oshi-cal-grid" role="group" aria-label="月間推し活カレンダー">
              {calendarCells.map((cell) => {
                const dayItems = itemsByDate.get(cell.ymd) ?? [];
                const isToday = cell.ymd === todayYmd;
                const isSelected = cell.ymd === selectedDate;
                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    className={`oshi-cal-cell ${cell.inCurrentMonth ? '' : 'is-outside'} ${isToday ? 'is-today' : ''}`}
                    aria-pressed={isSelected}
                    aria-label={`${cell.ymd}（予定 ${dayItems.length}件）`}
                    onClick={() => {
                      setSelectedDate(cell.ymd);
                      setFormDate(cell.ymd);
                    }}
                  >
                    <div className="oshi-cal-day-row">
                      <span className="oshi-cal-day-num">{cell.day}</span>
                      {dayItems.length > 0 && (
                        <span className="oshi-cal-more">{dayItems.length}</span>
                      )}
                    </div>

                    {dayItems.length > 0 && (
                      <>
                        <div className="oshi-cal-dots" aria-hidden="true">
                          {dayItems.slice(0, 4).map((ev) => {
                            const oshi = oshiMap.get(ev.oshiId);
                            return (
                              <span
                                key={ev.id}
                                className={`oshi-dot oshi-tone-${oshi?.color ?? 'emerald'}`}
                              />
                            );
                          })}
                        </div>
                        <div className="oshi-cal-mini-titles" aria-hidden="true">
                          {dayItems.slice(0, 2).map((ev) => {
                            const oshi = oshiMap.get(ev.oshiId);
                            return (
                              <span
                                key={ev.id}
                                className={`oshi-cal-mini-pill oshi-tone-${oshi?.color ?? 'emerald'} ${ev.completed ? 'is-done' : ''}`}
                              >
                                {ev.time ? `${ev.time} ` : ''}
                                {ev.title}
                              </span>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="oshi-box">
              <div className="breadcrumb-row">
                <h3 className="oshi-box-title tabular-nums">
                  {selectedDate} の予定（{selectedDateItems.length}件）
                </h3>
                <button
                  type="button"
                  className="btn btn-subtle btn-sm"
                  onClick={() => {
                    setFormDate(selectedDate);
                    setEntryTab('manual');
                  }}
                >
                  この日に予定を追加
                </button>
              </div>

              {selectedDateItems.length === 0 ? (
                <p className="text-sm text-muted">
                  この日に登録された予定はありません。「この日に予定を追加」や「公式文面を自動まとめ」から登録できます。
                </p>
              ) : (
                <div className="oshi-schedule-list">
                  {selectedDateItems.map(renderScheduleCard)}
                </div>
              )}
            </div>
          </div>
        )}

        {viewTab === 'list' && (
          <div className="oshi-schedule-list">
            {filteredItems.length === 0 ? (
              <div className="empty-state">
                <p>表示できる予定がありません。「サンプルデータで試す」か予定を追加してください。</p>
              </div>
            ) : (
              filteredItems.map(renderScheduleCard)
            )}
          </div>
        )}

        {viewTab === 'deadlines' && (
          <div className="oshi-schedule-list">
            {deadlineOnlyItems.length === 0 ? (
              <div className="empty-state">
                <p>チケット販売・申し込み締切の予定はまだありません。</p>
              </div>
            ) : (
              deadlineOnlyItems.map(renderScheduleCard)
            )}
          </div>
        )}
      </section>

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
