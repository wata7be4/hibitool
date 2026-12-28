export function TopNotice() {
  return (
    <section className="hero-section" aria-labelledby="hero-heading">
      <div className="hero-copy">
        <h1 id="hero-heading">毎日少しずつ育つ、完全ローカルの道具箱。</h1>
        <p className="hero-lead">
          「ヒビツール」は、登録不要・ブラウザ完結で使える実用ツール集です。入力した文章や画像は端末の中だけで処理され、外部サーバーへ送信されることはありません。
        </p>
        <div className="hero-actions">
          <a href="#/evolution" className="btn">
            進化ログを見る
          </a>
          <a href="#/feedback" className="btn btn-primary">
            ご意見・機能リクエスト
          </a>
        </div>
      </div>

      <div className="pillars-grid">
        <article className="pillar-card pillar-privacy">
          <span className="pillar-label">プライバシー設計</span>
          <h2 className="pillar-title">ツール本体はデータ送信ゼロ</h2>
          <p className="pillar-desc">
            すべての変換・計算はブラウザ内で完結します。収集されるのは、任意で送っていただいたご意見フォームの内容だけです。
          </p>
        </article>

        <article className="pillar-card">
          <span className="pillar-label">自動進化の実験</span>
          <h2 className="pillar-title">毎日 2:00（JST）頃にAIが更新</h2>
          <p className="pillar-desc">
            いただいたご意見や使いやすさの観点から、1日1アクションを目安に小さな改善や新ツールの追加を自動で行います。
          </p>
        </article>

        <article className="pillar-card pillar-notice">
          <span className="pillar-label">ご利用前のご注意</span>
          <h2 className="pillar-title">予告なく変更・削除される可能性</h2>
          <p className="pillar-desc">
            実験的なサービスのため、機能・仕様・見た目は予告なく変更されたり、古いツールが整理・削除されることがあります。
          </p>
        </article>
      </div>

      <details className="disclosure">
        <summary>プライバシーと自動進化のルールを詳しく見る</summary>
        <div className="disclosure-body">
          <p>
            ヒビツールが安心して使い続けられるように、自動更新には以下のガードレールを設けています。
          </p>
          <ul className="rule-list">
            <li>ツールモジュールの登録上限は 12 個までとし、増えすぎた場合は利用頻度や重複を踏まえて整理します。</li>
            <li>新しく追加したツールは、追加後 3 日間は削除しません。</li>
            <li>外部サーバーへの通信処理（API 呼び出し・解析スクリプト・外部フォント）は CI の自動チェックで禁止しています。</li>
            <li>ご意見フォームの内容は信頼されないデータとして扱い、安全な機能要望のみを抽出して反映します。</li>
            <li>すべての更新はテスト・ビルド・表示確認を通過したうえで、進化ログに記録して公開します。</li>
          </ul>
        </div>
      </details>
    </section>
  );
}
