import { useId, useMemo, useState } from 'react';
import {
  FEEDBACK_CONFIG,
  getConfiguredFeedbackEmbedUrl,
  toGoogleFormEmbedUrl,
} from '../config/feedback';

export function FeedbackView() {
  const previewInputId = useId();
  const configuredEmbedUrl = getConfiguredFeedbackEmbedUrl();
  const [previewInput, setPreviewInput] = useState('');
  const [appliedPreviewUrl, setAppliedPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string>('');
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const activeEmbedUrl = configuredEmbedUrl ?? appliedPreviewUrl;
  const openExternalUrl = useMemo(() => {
    if (!activeEmbedUrl) return null;
    try {
      const parsed = new URL(activeEmbedUrl);
      parsed.searchParams.delete('embedded');
      return parsed.toString();
    } catch {
      return activeEmbedUrl;
    }
  }, [activeEmbedUrl]);

  function handlePreviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { embedUrl, error } = toGoogleFormEmbedUrl(previewInput);
    if (error) {
      setPreviewError(error);
      return;
    }
    if (!embedUrl) {
      setPreviewError('Googleフォームの URL を入力してください。');
      return;
    }
    setPreviewError('');
    setIframeLoaded(false);
    setAppliedPreviewUrl(embedUrl);
  }

  return (
    <section className="stack-md" aria-labelledby="feedback-heading">
      <div className="stack-sm">
        <a href="#/" className="text-sm">
          ← 道具箱に戻る
        </a>
        <h1 id="feedback-heading">ご意見・機能リクエスト</h1>
        <p className="text-muted">
          このページに埋め込まれたフォームから、画面を離れずに直接アイデアや改善要望を送れます。
        </p>
      </div>

      <article className="info-card">
        <p className="callout callout-safe">{FEEDBACK_CONFIG.spreadsheetNote}</p>

        <div className="category-list">
          <div className="category-card">
            <h3>機能リクエスト</h3>
            <p className="text-sm text-muted">完全ローカルで動かしたい新しい道具のアイデア。</p>
          </div>
          <div className="category-card">
            <h3>改善要望</h3>
            <p className="text-sm text-muted">操作感や見やすさ、スマホ表示の改善案。</p>
          </div>
          <div className="category-card">
            <h3>不具合報告</h3>
            <p className="text-sm text-muted">うまく動かない手順や表示崩れの報告。</p>
          </div>
        </div>

        <div className="stack-sm">
          <h2>送信フォーム（ページ内埋め込み）</h2>

          {activeEmbedUrl ? (
            <div className="embed-shell">
              <div className="embed-chrome">
                <span>
                  {configuredEmbedUrl
                    ? 'Googleフォーム 埋め込み表示'
                    : 'プレビュー表示中（このブラウザ内のみ一時適用）'}
                </span>
                <div className="pill-row">
                  {!configuredEmbedUrl && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setAppliedPreviewUrl(null);
                        setIframeLoaded(false);
                      }}
                    >
                      プレビューを解除
                    </button>
                  )}
                  {openExternalUrl && (
                    <a
                      href={openExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm"
                    >
                      表示できない場合
                    </a>
                  )}
                </div>
              </div>
              {!iframeLoaded && (
                <p
                  className="field-hint"
                  role="status"
                  aria-live="polite"
                  style={{ padding: '0.75rem 1rem' }}
                >
                  フォームを読み込んでいます…
                </p>
              )}
              <iframe
                title="ヒビツール ご意見・機能リクエストフォーム"
                src={activeEmbedUrl}
                className="feedback-iframe"
                loading="lazy"
                onLoad={() => setIframeLoaded(true)}
              />
            </div>
          ) : (
            <div className="embed-shell">
              <div className="embed-chrome">
                <span>Embedded Form Slot</span>
                <span className="font-mono">?embedded=true 自動付与</span>
              </div>
              <div className="embed-placeholder">
                <h3>埋め込みフォームの URL を設定待ちです</h3>
                <p className="text-sm text-muted" style={{ maxInlineSize: '36rem' }}>
                  <code>src/config/feedback.ts</code> の <code>formUrl</code>（または{' '}
                  <code>VITE_FEEDBACK_FORM_URL</code>）に Googleフォームの公開 URL（
                  <code>https://docs.google.com/forms/d/e/.../viewform</code>）を設定すると、この枠の中にそのまま回答フォームが埋め込まれます。
                </p>
                <p className="field-hint">
                  ※ URL を設定するまでは外部通信は一切発生しません。詳しい手順は{' '}
                  <code>docs/FEEDBACK_SPEC.md</code> をご覧ください。
                </p>
              </div>
            </div>
          )}

          {!configuredEmbedUrl && (
            <details className="disclosure">
              <summary>今すぐ手元の Googleフォーム URL で埋め込み表示をプレビュー</summary>
              <form className="disclosure-body" onSubmit={handlePreviewSubmit}>
                <p>
                  作成した Googleフォームの公開 URL を貼り付けると、このページ内の埋め込み枠での見え方をその場で確認できます（保存・外部送信はしません）。
                </p>
                <div className="controls-row">
                  <div className="field" style={{ flex: '1 1 18rem' }}>
                    <label htmlFor={previewInputId} className="field-label">
                      Googleフォーム公開 URL
                    </label>
                    <input
                      id={previewInputId}
                      type="url"
                      className="input input-mono"
                      value={previewInput}
                      onChange={(e) => setPreviewInput(e.target.value)}
                      placeholder="https://docs.google.com/forms/d/e/.../viewform"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    埋め込みプレビュー
                  </button>
                </div>
                {previewError && (
                  <p className="callout callout-danger" role="alert">
                    {previewError}
                  </p>
                )}
              </form>
            </details>
          )}
        </div>

        <p className="field-hint">
          送信内容に個人情報・パスワード・機密情報を含めないようご注意ください。なお、セキュリティ上の理由から外部通信や危険なコード実行を求める要望には対応できません。
        </p>
      </article>
    </section>
  );
}
