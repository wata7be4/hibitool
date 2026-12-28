import { useId, useMemo, useState } from 'react';
import { analyzeText } from './logic';

const SAMPLE_TEXT = `日々ツールへようこそ！🌱

文章や画像はブラウザ内だけで処理されるため、外部サーバーへ送信されません。
家族の絵文字（👨‍👩‍👧‍👦）も、見た目どおり「1文字」として正確にカウントされます。`;

export function CharCounterTool() {
  const textareaId = useId();
  const limitId = useId();
  const progressId = useId();
  const [text, setText] = useState('');
  const [targetLimit, setTargetLimit] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState('');

  const stats = useMemo(() => analyzeText(text), [text]);
  const parsedLimit = Number.parseInt(targetLimit, 10);
  const hasLimit = Number.isFinite(parsedLimit) && parsedLimit > 0;
  const remaining = hasLimit ? parsedLimit - stats.charactersNoNewlines : 0;

  async function handleCopy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setStatusMessage('テキストをクリップボードにコピーしました。');
    } catch {
      setStatusMessage('コピーに失敗しました。手動で選択してコピーしてください。');
    }
  }

  function handleLoadSample() {
    setText(SAMPLE_TEXT);
    setTargetLimit('120');
    setStatusMessage('サンプル文章と目標文字数（120文字）を読み込みました。');
  }

  function handleClear() {
    setText('');
    setStatusMessage('入力をクリアしました。');
  }

  return (
    <div className="stack-md">
      <div className="field">
        <label htmlFor={textareaId} className="field-label">
          集計したいテキスト
        </label>
        <textarea
          id={textareaId}
          className="textarea"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (statusMessage) setStatusMessage('');
          }}
          placeholder="ここに文章を入力または貼り付けてください（端末内だけで集計されます）"
        />
      </div>

      <div className="controls-row">
        <div className="field" style={{ maxInlineSize: '12rem', flex: '1 1 9rem' }}>
          <label htmlFor={limitId} className="field-label">
            目標文字数（任意）
          </label>
          <input
            id={limitId}
            type="number"
            min={1}
            max={1000000}
            inputMode="numeric"
            className="input tabular-nums"
            placeholder="例: 400"
            value={targetLimit}
            onChange={(e) => setTargetLimit(e.target.value)}
          />
        </div>

        <div className="pill-row pill-row-start">
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={handleLoadSample}
          >
            サンプル文章で試す
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleCopy}
            disabled={!text}
          >
            コピー
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleClear}
            disabled={!text}
          >
            クリア
          </button>
        </div>
      </div>

      {hasLimit && (
        <div className="progress-wrap">
          <div className="breadcrumb-row text-sm">
            <label htmlFor={progressId} className="field-label">
              目標進捗（改行除く）
            </label>
            <span
              className="tabular-nums"
              style={{
                color: remaining < 0 ? 'var(--color-danger-ink)' : 'var(--color-ink-muted)',
                fontWeight: 600,
              }}
            >
              {remaining >= 0
                ? `あと ${remaining.toLocaleString()} 文字`
                : `${Math.abs(remaining).toLocaleString()} 文字オーバー`}
            </span>
          </div>
          <progress
            id={progressId}
            className="progress-bar"
            max={parsedLimit}
            value={Math.min(stats.charactersNoNewlines, parsedLimit)}
          />
        </div>
      )}

      <div className="stats-grid" aria-label="集計結果">
        <div className="stat-tile stat-primary">
          <span className="stat-label">文字数（すべて）</span>
          <span className="stat-value">{stats.characters.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">改行を除く</span>
          <span className="stat-value">{stats.charactersNoNewlines.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">空白・改行を除く</span>
          <span className="stat-value">{stats.charactersNoSpaces.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">行数（空行含む）</span>
          <span className="stat-value">{stats.lines.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">本文の行数</span>
          <span className="stat-value">{stats.nonEmptyLines.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">段落数</span>
          <span className="stat-value">{stats.paragraphs.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">UTF-8 バイト数</span>
          <span className="stat-value">{stats.utf8Bytes.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">原稿用紙（400字）</span>
          <span className="stat-value">{stats.manuscriptPages.toLocaleString()}枚</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">読了目安</span>
          <span className="stat-value">
            {stats.readingMinutes === 0 ? '0分' : `約${stats.readingMinutes}分`}
          </span>
        </div>
      </div>

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
