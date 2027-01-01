import { useEffect, useState } from 'react';
import { getNextEvolutionCountdown } from '../utils/evolutionSchedule';

interface TopNoticeProps {
  moduleCount: number;
  maxModules: number;
  externalCount: number;
  onOpenPrivacy: () => void;
  onOpenPalette: () => void;
}

export function TopNotice({
  moduleCount,
  maxModules,
  externalCount,
  onOpenPrivacy,
  onOpenPalette,
}: TopNoticeProps) {
  const [countdown, setCountdown] = useState(() => getNextEvolutionCountdown());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getNextEvolutionCountdown());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="hero-section" aria-labelledby="hero-heading">
      <div className="hero-grid">
        <div className="hero-copy">
          <p className="hero-kicker">LOCAL-FIRST · AUTONOMOUS DAILY LAB</p>
          <h1 id="hero-heading">
            毎日少しずつ育つ、
            <br />
            完全ローカルの道具箱。
          </h1>
          <p className="hero-lead">
            登録不要・インストール不要。文章や画像はすべて端末内だけで処理し、外部サーバーへ送信しません。毎朝 2:00（JST）頃に AI が1アクションずつ改善・進化を続ける実験的ツール集です。
          </p>

          <div className="hero-actions">
            <a href="#tools-shelf" className="btn btn-primary">
              ツールを使う
            </a>
            <button type="button" className="btn" onClick={onOpenPalette}>
              クイック検索 <kbd>⌘K</kbd>
            </button>
            <a href="#/feedback" className="btn btn-subtle">
              ご意見を送る
            </a>
          </div>

          <div className="hero-facts" aria-label="ご利用前の3つのご案内">
            <div className="fact-item">
              <span className="fact-title">データ送信ゼロ</span>
              <span className="fact-desc">
                ツール本体は完全ローカル処理。収集するのはご意見フォーム送信内容のみ。
              </span>
            </div>
            <div className="fact-item">
              <span className="fact-title">毎朝 02:00 JST 更新</span>
              <span className="fact-desc">
                AI がテスト・ビルド・表示検証を経て、1日1件ずつ更新します。
              </span>
            </div>
            <div className="fact-item">
              <span className="fact-title">実験的サービス</span>
              <span className="fact-desc">
                機能や見た目は予告なく変更・整理・削除される可能性があります。
              </span>
            </div>
          </div>
        </div>

        <aside className="studio-console" aria-label="自動進化とプライバシーの実測ステータス">
          <div className="console-top">
            <span>HIBI STUDIO · LIVE STATUS</span>
            <span className="console-badge">
              <span className="status-dot" aria-hidden="true" />
              LOCAL ONLY
            </span>
          </div>

          <div className="console-countdown-block">
            <span className="console-label">次回の自動進化まで（{countdown.nextRunLabel}）</span>
            <div className="console-timer" aria-live="off">
              {countdown.formatted}
            </div>
            <span className="console-sub">
              1日1アクション / 最大5ファイル目安で安全に更新
            </span>
          </div>

          <div className="console-meter">
            <div className="console-meter-row">
              <span>モジュール稼働スロット</span>
              <span className="font-mono tabular-nums">
                {moduleCount} / {maxModules}
              </span>
            </div>
            <div
              className="slot-bar"
              role="img"
              aria-label={`最大${maxModules}個中${moduleCount}個のツールが稼働中`}
            >
              {Array.from({ length: maxModules }, (_, index) => (
                <span
                  key={index}
                  className={`slot-cell ${index < moduleCount ? 'is-filled' : ''}`}
                />
              ))}
            </div>
          </div>

          <button type="button" className="console-audit-btn" onClick={onOpenPrivacy}>
            <span>ブラウザ実測・外部通信</span>
            <span className="console-audit-count">{externalCount} 件 →</span>
          </button>
        </aside>
      </div>

      <details className="disclosure">
        <summary>プライバシー設計と自動進化ガードレールを詳しく見る</summary>
        <div className="disclosure-body">
          <ul className="rule-list">
            <li>モジュール上限は {maxModules} 個。枠が近づくと既存改善や機能統合を優先し、重複度・更新履歴・ご意見／「残してほしい」応援をもとに整理します。</li>
            <li>新しく追加したツールは、追加日から 3 日間は削除しません。</li>
            <li>外部 API・解析タグ・外部フォント・CDN の混入は CI（<code>scripts/check-invariants.mjs</code>）で自動ブロックします。</li>
            <li>ご意見フォームの内容は常に信頼されないデータとして扱い、安全な機能要望のみを抽出します。</li>
          </ul>
          <p>
            過去の変更履歴は <a href="#/evolution">進化ログ</a>、リクエストの「できること／できないこと」具体例は{' '}
            <a href="#/feedback">ご意見・機能リクエスト</a> から確認できます。
          </p>
        </div>
      </details>
    </section>
  );
}
