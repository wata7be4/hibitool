import { useEffect, useState } from 'react';
import { EvolutionLogView } from './components/EvolutionLogView';
import { FeedbackView } from './components/FeedbackView';
import { Footer } from './components/Footer';
import { Header, type ActiveRoute } from './components/Header';
import { ToolIcon } from './components/Icon';
import { TopNotice } from './components/TopNotice';
import { TOOL_MODULES, getToolModuleById } from './modules/registry';
import type { ToolCategory } from './types/module';

const CATEGORY_LABELS: Record<ToolCategory, string> = {
  text: '文章',
  image: '画像',
  utility: '便利道具',
  developer: '開発',
};

function parseHashRoute(hash: string): ActiveRoute {
  const path = hash.replace(/^#/, '') || '/';
  if (path === '/evolution') {
    return { kind: 'evolution' };
  }
  if (path === '/feedback') {
    return { kind: 'feedback' };
  }
  if (path.startsWith('/tool/')) {
    const toolId = decodeURIComponent(path.slice('/tool/'.length).split('?')[0] ?? '');
    if (getToolModuleById(toolId)) {
      return { kind: 'tool', toolId };
    }
  }
  return { kind: 'home' };
}

export function App() {
  const [route, setRoute] = useState<ActiveRoute>(() => parseHashRoute(window.location.hash));

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (route.kind === 'evolution') {
      document.title = '進化ログ｜ヒビツール';
    } else if (route.kind === 'feedback') {
      document.title = 'ご意見・機能リクエスト｜ヒビツール';
    } else if (route.kind === 'tool') {
      const mod = getToolModuleById(route.toolId);
      document.title = mod ? `${mod.name}｜ヒビツール` : 'ヒビツール';
    } else {
      document.title = 'ヒビツール｜毎日少しずつ育つ完全ローカル道具箱';
    }
  }, [route]);

  const activeTool = route.kind === 'tool' ? getToolModuleById(route.toolId) : undefined;
  const ActiveToolComponent = activeTool?.component;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        メインコンテンツへスキップ
      </a>

      <Header route={route} />

      <main id="main-content" className="container main-content" tabIndex={-1}>
        {route.kind === 'home' && (
          <>
            <TopNotice />

            <section aria-labelledby="tools-heading">
              <div className="section-header">
                <h2 id="tools-heading">いま使えるツール</h2>
                <span className="section-meta tabular-nums">
                  {TOOL_MODULES.length} / 12 モジュール稼働中
                </span>
              </div>

              <div className="tool-grid-wrapper">
                <ul className="tool-grid">
                  {TOOL_MODULES.map((mod) => (
                    <li key={mod.id}>
                      <a href={`#/tool/${encodeURIComponent(mod.id)}`} className="tool-card">
                        <div className="tool-card-top">
                          <span className="tool-icon">
                            <ToolIcon icon={mod.icon} />
                          </span>
                          <span className={`category-badge category-${mod.category}`}>
                            {CATEGORY_LABELS[mod.category]}
                          </span>
                        </div>
                        <div className="stack-sm">
                          <h3>{mod.name}</h3>
                          <p className="tool-card-desc">{mod.shortDescription}</p>
                        </div>
                        <div className="tool-card-footer">
                          <span>開く</span>
                          <span aria-hidden="true">→</span>
                        </div>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        )}

        {route.kind === 'tool' && activeTool && ActiveToolComponent && (
          <section className="stack-md" aria-labelledby="active-tool-heading">
            <div className="workspace-header">
              <div className="breadcrumb-row">
                <a href="#/" className="text-sm">
                  ← 道具箱に戻る
                </a>
                <nav className="tool-switcher" aria-label="ツール切り替え">
                  {TOOL_MODULES.map((mod) => (
                    <a
                      key={mod.id}
                      href={`#/tool/${encodeURIComponent(mod.id)}`}
                      className="switcher-link"
                      aria-current={mod.id === activeTool.id ? 'page' : undefined}
                    >
                      {mod.name}
                    </a>
                  ))}
                </nav>
              </div>
              <div className="stack-sm">
                <h1 id="active-tool-heading">{activeTool.name}</h1>
                <p className="text-muted">{activeTool.shortDescription}</p>
              </div>
            </div>

            <div className="workspace-panel">
              <ActiveToolComponent />
            </div>
          </section>
        )}

        {route.kind === 'evolution' && <EvolutionLogView />}

        {route.kind === 'feedback' && <FeedbackView />}
      </main>

      <Footer />
    </div>
  );
}
