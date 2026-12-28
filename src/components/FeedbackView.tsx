import { FEEDBACK_CONFIG, getFeedbackFormUrl } from '../config/feedback';

export function FeedbackView() {
  const formUrl = getFeedbackFormUrl();

  return (
    <section className="stack-md" aria-labelledby="feedback-heading">
      <div className="stack-sm">
        <a href="#/" className="text-sm">
          ← 道具箱に戻る
        </a>
        <h1 id="feedback-heading">ご意見・機能リクエスト</h1>
        <p className="text-muted">
          「こんな完全ローカルツールがほしい」「ここが使いにくい」「不具合を見つけた」といった声をもとに、毎朝の自動進化を進めていきます。
        </p>
      </div>

      <article className="info-card">
        <div className="stack-sm">
          <h2>データの取り扱いについて</h2>
          <p className="callout callout-safe">
            {FEEDBACK_CONFIG.spreadsheetNote}
          </p>
          <p className="text-sm text-muted">
            送信内容に個人情報・パスワード・機密情報を含めないようご注意ください。なお、セキュリティ上の理由から、外部通信や危険なコード実行を求めるご要望には対応できません。
          </p>
        </div>

        <div className="stack-sm">
          <h2>受付中のカテゴリ</h2>
          <div className="category-list">
            <div className="category-card">
              <h3>機能リクエスト</h3>
              <p className="text-sm text-muted">
                ブラウザ完結で動かせそうな新しい道具や便利機能のアイデア。
              </p>
            </div>
            <div className="category-card">
              <h3>改善要望</h3>
              <p className="text-sm text-muted">
                既存ツールの操作感、表示の見やすさ、スマホ対応の改善案。
              </p>
            </div>
            <div className="category-card">
              <h3>不具合報告</h3>
              <p className="text-sm text-muted">
                うまく動作しない操作手順や表示崩れのご報告。
              </p>
            </div>
          </div>
        </div>

        <div className="stack-sm">
          <h2>送信フォーム</h2>
          {formUrl ? (
            <div>
              <a
                href={formUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                Googleフォームを開く（外部リンク）
              </a>
            </div>
          ) : (
            <div className="callout callout-warn stack-sm">
              <strong>フォーム URL は準備中です</strong>
              <p className="text-sm">
                <code>src/config/feedback.ts</code> の <code>formUrl</code>（またはビルド時環境変数{' '}
                <code>VITE_FEEDBACK_FORM_URL</code>）に Googleフォームの公開 URL を設定すると、ここから直接送信できるようになります。
              </p>
              <p className="text-sm">
                連携仕様とスプレッドシート列構成はリポジトリ内の <code>docs/FEEDBACK_SPEC.md</code> をご覧ください。
              </p>
            </div>
          )}
        </div>
      </article>
    </section>
  );
}
