import { useEffect, useId, useRef, useState } from 'react';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CONFIG,
  FEEDBACK_MAX_DETAIL,
  FEEDBACK_MAX_TITLE,
  type FeedbackCategory,
  getConfiguredFeedbackEndpointUrl,
  validateFeedbackSubmission,
  validateGasEndpointUrl,
} from '../config/feedback';
import { TOOL_MODULES } from '../modules/registry';

type SubmitStatus = 'idle' | 'submitting' | 'submitted';

export function FeedbackView() {
  const titleId = useId();
  const detailId = useId();
  const toolSelectId = useId();
  const testEndpointId = useId();
  const iframeName = `hibitool-feedback-target-${useId().replace(/:/g, '')}`;

  const configuredEndpoint = getConfiguredFeedbackEndpointUrl();
  const [testEndpointInput, setTestEndpointInput] = useState('');
  const [appliedTestEndpoint, setAppliedTestEndpoint] = useState<string | null>(null);
  const [endpointError, setEndpointError] = useState('');

  const [category, setCategory] = useState<FeedbackCategory>('機能リクエスト');
  const [targetTool, setTargetTool] = useState('新規ツール希望');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [formError, setFormError] = useState('');
  const [status, setStatus] = useState<SubmitStatus>('idle');

  const submitTimerRef = useRef<number | null>(null);
  const activeEndpoint = configuredEndpoint ?? appliedTestEndpoint;

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  function completeSubmission() {
    if (submitTimerRef.current !== null) {
      window.clearTimeout(submitTimerRef.current);
      submitTimerRef.current = null;
    }
    setStatus('submitted');
    setTitle('');
    setDetail('');
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (!activeEndpoint) {
      e.preventDefault();
      setFormError(
        'まだ送信先（GAS Webアプリ URL）が設定されていません。下の「設定・テスト接続」から一時的に URL を指定できます。',
      );
      return;
    }

    const validation = validateFeedbackSubmission({ category, title, detail });
    if (!validation.valid) {
      e.preventDefault();
      setFormError(validation.error ?? '入力内容をご確認ください。');
      return;
    }

    setFormError('');
    setStatus('submitting');

    // Cross-origin iframe load events can occasionally be suppressed; ensure UI always resolves cleanly.
    submitTimerRef.current = window.setTimeout(() => {
      completeSubmission();
    }, 2800);
  }

  function handleIframeLoad() {
    if (status === 'submitting') {
      completeSubmission();
    }
  }

  function handleApplyTestEndpoint(e: React.FormEvent) {
    e.preventDefault();
    const { endpointUrl, error } = validateGasEndpointUrl(testEndpointInput);
    if (error) {
      setEndpointError(error);
      return;
    }
    if (!endpointUrl) {
      setEndpointError('GAS ウェブアプリの /exec URL を入力してください。');
      return;
    }
    setEndpointError('');
    setAppliedTestEndpoint(endpointUrl);
    setFormError('');
  }

  return (
    <section className="stack-md" aria-labelledby="feedback-heading">
      <div className="stack-sm">
        <a href="#/" className="text-sm">
          ← 道具箱に戻る
        </a>
        <h1 id="feedback-heading">ご意見・機能リクエスト</h1>
        <p className="text-muted">
          この画面からそのまま送信できます。外部フォームへの移動はなく、ライト／ダーク配色にも自動で馴染みます。
        </p>
      </div>

      <article className="info-card">
        <p className="callout callout-safe">{FEEDBACK_CONFIG.spreadsheetNote}</p>

        {!activeEndpoint && (
          <div className="callout callout-warn stack-sm">
            <strong>送信先の GAS Webアプリ URL を設定待ちです</strong>
            <p className="text-sm">
              連携スプレッドシート（<code>responses</code> タブ）は作成済みです。リポジトリ内の{' '}
              <code>scripts/gas-feedback-webapp.gs</code> をデプロイして発行された <code>/exec</code>{' '}
              URL を <code>src/config/feedback.ts</code> に設定すると送信が有効になります。
            </p>
          </div>
        )}

        {status === 'submitted' ? (
          <div className="embed-placeholder" role="status" aria-live="polite">
            <span className="verdict-pill" style={{ fontSize: '0.82rem', paddingInline: '0.75rem' }}>
              送信完了
            </span>
            <h2>ご意見ありがとうございました！</h2>
            <p className="text-sm text-muted" style={{ maxInlineSize: '34rem' }}>
              管理用スプレッドシートへ送信しました。毎朝 2:00（JST）頃の自動進化ジョブで内容を確認し、安全に反映できる要望から順次取り込んでいきます。
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setStatus('idle')}
            >
              続けて別の要望を送る
            </button>
          </div>
        ) : (
          <form
            className="feedback-form"
            method="POST"
            action={activeEndpoint ?? undefined}
            target={iframeName}
            acceptCharset="UTF-8"
            onSubmit={handleFormSubmit}
          >
            <fieldset className="feedback-fieldset">
              <legend className="field-label">種別</legend>
              <div className="radio-segment-group">
                {FEEDBACK_CATEGORIES.map((item) => (
                  <label key={item} className="radio-segment-item">
                    <input
                      type="radio"
                      name="category"
                      value={item}
                      checked={category === item}
                      onChange={() => setCategory(item)}
                      className="visually-hidden"
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="controls-grid">
              <div className="field">
                <label htmlFor={toolSelectId} className="field-label">
                  対象ツール
                </label>
                <select
                  id={toolSelectId}
                  name="target_tool"
                  className="select"
                  value={targetTool}
                  onChange={(e) => setTargetTool(e.target.value)}
                >
                  <option value="新規ツール希望">新規ツール希望</option>
                  {TOOL_MODULES.map((mod) => (
                    <option key={mod.id} value={mod.name}>
                      {mod.name}
                    </option>
                  ))}
                  <option value="その他・全体">その他・全体</option>
                </select>
              </div>

              <div className="field">
                <div className="field-header-row">
                  <label htmlFor={titleId} className="field-label">
                    タイトル（必須）
                  </label>
                  <span className="field-hint tabular-nums">
                    {title.length} / {FEEDBACK_MAX_TITLE}
                  </span>
                </div>
                <input
                  id={titleId}
                  name="title"
                  type="text"
                  className="input"
                  required
                  maxLength={FEEDBACK_MAX_TITLE}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例: JSON整形ツールを追加してほしい"
                />
              </div>
            </div>

            <div className="field">
              <div className="field-header-row">
                <label htmlFor={detailId} className="field-label">
                  詳細内容（必須）
                </label>
                <span className="field-hint tabular-nums">
                  {detail.length} / {FEEDBACK_MAX_DETAIL}
                </span>
              </div>
              <textarea
                id={detailId}
                name="detail"
                className="textarea"
                style={{ minBlockSize: '9.5rem' }}
                required
                maxLength={FEEDBACK_MAX_DETAIL}
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                placeholder="どんな場面で困っているか、希望する動作、不具合の再現手順などをご記入ください。個人情報・パスワード等は入力しないでください。"
              />
            </div>

            {/* Bot honeypot field */}
            <div className="visually-hidden" aria-hidden="true">
              <label htmlFor={`${iframeName}-hp`}>Website</label>
              <input
                id={`${iframeName}-hp`}
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
              />
            </div>

            {formError && (
              <p className="callout callout-danger" role="alert">
                {formError}
              </p>
            )}

            <div className="breadcrumb-row">
              <p className="field-hint">
                {activeEndpoint
                  ? '送信時のみ管理用スプレッドシートへ通信します。'
                  : '送信先 URL 未設定のため、現在この画面から外部通信は一切発生しません。'}
              </p>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={status === 'submitting' || !activeEndpoint}
              >
                {status === 'submitting' ? '送信中…' : 'この内容で送信する'}
              </button>
            </div>
          </form>
        )}

        <iframe
          name={iframeName}
          title="ご意見送信処理フレーム"
          hidden
          onLoad={handleIframeLoad}
        />

        {!configuredEndpoint && (
          <details className="disclosure">
            <summary>設定・テスト接続（デプロイ済み GAS Webアプリ URL で試す）</summary>
            <form className="disclosure-body" onSubmit={handleApplyTestEndpoint}>
              <p>
                <code>scripts/gas-feedback-webapp.gs</code> をスプレッドシートに貼り付けてデプロイした{' '}
                <code>/exec</code> URL を入力すると、その場で送信テストができます（このブラウザタブ内のみ一時適用）。
              </p>
              <div className="controls-row">
                <div className="field" style={{ flex: '1 1 18rem' }}>
                  <label htmlFor={testEndpointId} className="field-label">
                    GAS ウェブアプリ URL（/exec）
                  </label>
                  <input
                    id={testEndpointId}
                    type="url"
                    className="input input-mono"
                    value={testEndpointInput}
                    onChange={(e) => setTestEndpointInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                  />
                </div>
                <button type="submit" className="btn btn-sm">
                  一時接続する
                </button>
                {appliedTestEndpoint && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setAppliedTestEndpoint(null);
                      setTestEndpointInput('');
                    }}
                  >
                    解除
                  </button>
                )}
              </div>
              {endpointError && (
                <p className="callout callout-danger" role="alert">
                  {endpointError}
                </p>
              )}
            </form>
          </details>
        )}

        <p className="field-hint">
          セキュリティ上の理由から、外部通信や危険なコード実行を求めるご要望には対応できません。
        </p>
      </article>
    </section>
  );
}
