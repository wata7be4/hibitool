import { SproutIcon } from './Icon';

export type ActiveRoute =
  | { kind: 'home' }
  | { kind: 'tool'; toolId: string }
  | { kind: 'evolution' }
  | { kind: 'feedback' };

interface HeaderProps {
  route: ActiveRoute;
}

export function Header({ route }: HeaderProps) {
  const isHome = route.kind === 'home' || route.kind === 'tool';

  return (
    <header className="site-header">
      <div className="container header-inner">
        <a href="#/" className="brand-link" aria-label="ヒビツール ホームへ戻る">
          <span className="brand-mark">
            <SproutIcon />
          </span>
          <span>ヒビツール</span>
          <span className="brand-sub">送信ゼロ</span>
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
      </div>
    </header>
  );
}
