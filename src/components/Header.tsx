import type { FeedbackIntent } from '../config/feedback';
import { MoonIcon, SearchIcon, SproutIcon, SunIcon } from './Icon';

export type ActiveRoute =
  | { kind: 'home' }
  | { kind: 'tool'; toolId: string; redirectedFrom?: string }
  | { kind: 'evolution' }
  | { kind: 'feedback'; toolId?: string; intent?: FeedbackIntent };

interface HeaderProps {
  route: ActiveRoute;
  externalCount: number;
  onOpenPalette: () => void;
  onOpenPrivacy: () => void;
  onToggleTheme: () => void;
}

export function Header({
  route,
  externalCount,
  onOpenPalette,
  onOpenPrivacy,
  onToggleTheme,
}: HeaderProps) {
  const isHome = route.kind === 'home' || route.kind === 'tool';

  return (
    <header className="site-header">
      <div className="container header-inner">
        <a href="#/" className="brand-link" aria-label="日々ツール ホームへ戻る">
          <span className="brand-mark">
            <SproutIcon />
          </span>
          <span>日々ツール</span>
        </a>

        <nav className="primary-nav" aria-label="メインナビゲーション">
          <ul className="nav-list">
            <li>
              <a
                href="#/"
                className="nav-link"
                aria-current={isHome ? 'page' : undefined}
              >
                道具箱
              </a>
            </li>
            <li>
              <a
                href="#/evolution"
                className="nav-link"
                aria-current={route.kind === 'evolution' ? 'page' : undefined}
              >
                進化ログ
              </a>
            </li>
            <li>
              <a
                href="#/feedback"
                className="nav-link"
                aria-current={route.kind === 'feedback' ? 'page' : undefined}
              >
                ご意見
              </a>
            </li>
          </ul>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className={`privacy-chip ${externalCount > 0 ? 'has-external' : ''}`}
            onClick={onOpenPrivacy}
            aria-label={`ブラウザ実測の外部送信件数: ${externalCount}件。詳細を確認`}
          >
            <span className="status-dot" aria-hidden="true" />
            <span>外部送信 {externalCount}</span>
          </button>

          <button
            type="button"
            className="icon-btn cmd-trigger"
            onClick={onOpenPalette}
            aria-label="ツールをすばやく検索"
          >
            <SearchIcon />
            <span>検索</span>
            <kbd>⌘K</kbd>
          </button>

          <button
            type="button"
            className="icon-btn theme-btn"
            onClick={onToggleTheme}
            aria-label="カラーテーマを切り替え"
          >
            <span className="icon-to-dark">
              <MoonIcon />
              <span className="visually-hidden">ダークテーマに切り替え</span>
            </span>
            <span className="icon-to-light">
              <SunIcon />
              <span className="visually-hidden">ライトテーマに切り替え</span>
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
