import { useCallback, useEffect, useMemo, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { EvolutionLogView } from './components/EvolutionLogView';
import { FeedbackView } from './components/FeedbackView';
import { Footer } from './components/Footer';
import { Header, type ActiveRoute } from './components/Header';
import { PinIcon, ToolIcon } from './components/Icon';
import { PrivacyInspectorDialog } from './components/PrivacyInspectorDialog';
import { TopNotice } from './components/TopNotice';
import { buildFeedbackHref, parseFeedbackRouteParams } from './config/feedback';
import { MAX_MODULES, TOOL_MODULES, getToolModuleById, resolveToolModule } from './modules/registry';
import type { ToolCategory } from './types/module';
import {
  applyColorSchemeMeta,
  getStoredColorScheme,
  loadPinnedToolIds,
  savePinnedToolIds,
  toggleColorSchemePreference,
} from './utils/localPrefs';
import { collectLivePrivacyAudit, type PrivacyAuditSummary } from './utils/privacyMonitor';

const CATEGORY_LABELS: Record<ToolCategory, string> = {
  text: '文章',
  image: '画像',
  utility: '便利道具',
  developer: '開発',
};

const FILTER_OPTIONS: readonly { value: 'all' | 'pinned' | ToolCategory; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'pinned', label: 'ピン留め' },
  { value: 'text', label: '文章' },
  { value: 'image', label: '画像' },
  { value: 'utility', label: '便利道具' },
];

function parseHashRoute(hash: string): ActiveRoute {
  const rawPath = hash.replace(/^#/, '') || '/';
  const [pathname, rawQuery = ''] = rawPath.split('?');
  if (pathname === '/evolution') {
    return { kind: 'evolution' };
  }
  if (pathname === '/feedback') {
    return { kind: 'feedback', ...parseFeedbackRouteParams(rawQuery) };
  }
  if (pathname.startsWith('/tool/')) {
    const toolId = decodeURIComponent(pathname.slice('/tool/'.length));
    const resolved = resolveToolModule(toolId);
    if (resolved) {
      return {
        kind: 'tool',
        toolId: resolved.module.id,
        redirectedFrom: resolved.redirectedFrom,
      };
    }
  }
  return { kind: 'home' };
}

function transitionView(update: () => void) {
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => unknown;
  };
  if (!reduced && typeof docWithVT.startViewTransition === 'function') {
    docWithVT.startViewTransition(update);
  } else {
    update();
  }
}

export function App() {
  const [route, setRoute] = useState<ActiveRoute>(() => parseHashRoute(window.location.hash));
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedToolIds());
  const [filterCategory, setFilterCategory] = useState<'all' | 'pinned' | ToolCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [audit, setAudit] = useState<PrivacyAuditSummary>(() => collectLivePrivacyAudit());

  const refreshAudit = useCallback(() => {
    setAudit(collectLivePrivacyAudit());
  }, []);

  const navigateTo = useCallback((hash: string) => {
    if (window.location.hash === hash) {
      return;
    }
    window.location.hash = hash;
  }, []);

  const handleToggleTheme = useCallback(() => {
    toggleColorSchemePreference();
  }, []);

  const handleTogglePin = useCallback((toolId: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(toolId)
        ? prev.filter((id) => id !== toolId)
        : [toolId, ...prev];
      savePinnedToolIds(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const nextRoute = parseHashRoute(window.location.hash);
      transitionView(() => {
        setRoute(nextRoute);
      });
      window.scrollTo({ top: 0, behavior: 'auto' });
      window.setTimeout(refreshAudit, 250);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [refreshAudit]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        applyColorSchemeMeta(getStoredColorScheme());
      } else if (e.key === 'hibitool:pins') {
        setPinnedIds(loadPinnedToolIds());
      }
    };
    applyColorSchemeMeta(getStoredColorScheme());
    const colorSchemeMedia =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const onSchemeChange = () => {
      applyColorSchemeMeta(getStoredColorScheme());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('storage', onStorage);
    colorSchemeMedia?.addEventListener('change', onSchemeChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('storage', onStorage);
      colorSchemeMedia?.removeEventListener('change', onSchemeChange);
    };
  }, []);

  useEffect(() => {
    if (route.kind === 'evolution') {
      document.title = '進化ログ｜日々ツール';
    } else if (route.kind === 'feedback') {
      document.title = 'ご意見・機能リクエスト｜日々ツール';
    } else if (route.kind === 'tool') {
      const mod = getToolModuleById(route.toolId);
      document.title = mod ? `${mod.name}｜日々ツール` : '日々ツール';
    } else {
      document.title = '日々ツール｜毎日少しずつ育つ完全ローカル道具箱';
    }
  }, [route]);

  useEffect(() => {
    const id = window.setTimeout(refreshAudit, 400);
    return () => window.clearTimeout(id);
  }, [refreshAudit]);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = TOOL_MODULES.filter((mod) => {
      if (filterCategory === 'pinned' && !pinnedIds.includes(mod.id)) {
        return false;
      }
      if (
        filterCategory !== 'all' &&
        filterCategory !== 'pinned' &&
        mod.category !== filterCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        mod.name.toLowerCase().includes(q) ||
        mod.shortDescription.toLowerCase().includes(q) ||
        mod.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });

    // Float pinned tools to the front while preserving registry order
    return [...list].sort((a, b) => {
      const aPinned = pinnedIds.includes(a.id) ? 0 : 1;
      const bPinned = pinnedIds.includes(b.id) ? 0 : 1;
      return aPinned - bPinned;
    });
  }, [filterCategory, pinnedIds, searchQuery]);

  const activeTool = route.kind === 'tool' ? getToolModuleById(route.toolId) : undefined;
  const ActiveToolComponent = activeTool?.component;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        メインコンテンツへスキップ
      </a>

      <Header
        route={route}
        externalCount={audit.externalCount}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenPrivacy={() => setPrivacyOpen(true)}
        onToggleTheme={handleToggleTheme}
      />

      <main id="main-content" className="container main-content" tabIndex={-1}>
        {route.kind === 'home' && (
          <>
            <TopNotice
              moduleCount={TOOL_MODULES.length}
              maxModules={MAX_MODULES}
              externalCount={audit.externalCount}
              onOpenPrivacy={() => setPrivacyOpen(true)}
              onOpenPalette={() => setPaletteOpen(true)}
            />

            <section id="tools-shelf" aria-labelledby="tools-heading">
              <div className="shelf-toolbar">
                <div className="stack-sm" style={{ gap: '0.15rem' }}>
                  <h2 id="tools-heading">いま使えるツール</h2>
                  <p className="field-hint tabular-nums">
                    {filteredTools.length} / {TOOL_MODULES.length} 件表示（★で上部にピン留め・端末内保存）
                  </p>
                </div>

                <search className="shelf-search-row" aria-label="ツールを絞り込む">
                  <div className="filter-chips" role="group" aria-label="カテゴリ絞り込み">
                    {FILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className="filter-chip"
                        aria-pressed={filterCategory === opt.value}
                        onClick={() => setFilterCategory(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="search-input-wrap">
                    <input
                      type="search"
                      className="search-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ツールを絞り込み…"
                      aria-label="キーワードでツールを絞り込む"
                    />
                  </div>
                </search>
              </div>

              {filteredTools.length === 0 ? (
                <div className="empty-state">
                  <p>
                    {filterCategory === 'pinned'
                      ? 'まだピン留めしたツールがありません。各カードの★を押すと上部に固定できます。'
                      : '条件に一致するツールが見つかりませんでした。'}
                  </p>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setFilterCategory('all');
                      setSearchQuery('');
                    }}
                  >
                    絞り込みをリセット
                  </button>
                </div>
              ) : (
                <div className="tool-grid-wrapper">
                  <ul className="tool-grid">
                    {filteredTools.map((mod) => {
                      const isPinned = pinnedIds.includes(mod.id);
                      return (
                        <li key={mod.id}>
                          <article className="tool-card-shell">
                            <button
                              type="button"
                              className="pin-btn"
                              aria-pressed={isPinned}
                              aria-label={
                                isPinned
                                  ? `${mod.name} のピン留めを解除`
                                  : `${mod.name} をピン留め`
                              }
                              onClick={() => handleTogglePin(mod.id)}
                            >
                              <PinIcon filled={isPinned} />
                            </button>

                            <a
                              href={`#/tool/${encodeURIComponent(mod.id)}`}
                              className="tool-card-link"
                            >
                              <div className="tool-card-top">
                                <span className={`tool-icon icon-${mod.category}`}>
                                  <ToolIcon icon={mod.icon} />
                                </span>
                                <span className="category-badge">
                                  {CATEGORY_LABELS[mod.category]}
                                </span>
                              </div>

                              <div className="stack-sm">
                                <h3>{mod.name}</h3>
                                <p className="tool-card-desc">{mod.shortDescription}</p>
                              </div>

                              <div className="highlight-row">
                                {mod.highlights.map((chip) => (
                                  <span key={chip} className="highlight-chip">
                                    {chip}
                                  </span>
                                ))}
                              </div>

                              <div className="tool-card-footer">
                                <span>ツールを開く</span>
                                <span className="card-arrow" aria-hidden="true">
                                  →
                                </span>
                              </div>
                            </a>
                          </article>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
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
              {route.redirectedFrom && (
                <p className="callout callout-safe">
                  旧ツール（<code>{route.redirectedFrom}</code>）は「{activeTool.name}
                  」へ統合されました。引き続きこちらでご利用いただけます。
                </p>
              )}
            </div>

            <div className="workspace-panel">
              <ActiveToolComponent />
            </div>

            <aside className="tool-feedback-bar" aria-label="このツールへのフィードバック">
              <div className="tool-feedback-copy">
                <strong>このツールは役に立ちましたか？</strong>
                <span>
                  「残してほしい」応援や改善要望は、12枠の上限整理の判断材料になります（送信ボタンを押すまで外部通信ゼロ）。
                </span>
              </div>
              <div className="tool-feedback-actions">
                <a
                  href={buildFeedbackHref(activeTool.id, 'keep')}
                  className="btn btn-subtle btn-sm"
                >
                  ★ 残してほしい（応援）
                </a>
                <a
                  href={buildFeedbackHref(activeTool.id, 'improve')}
                  className="btn btn-sm"
                >
                  改善・不具合を伝える
                </a>
              </div>
            </aside>
          </section>
        )}

        {route.kind === 'evolution' && <EvolutionLogView />}

        {route.kind === 'feedback' && (
          <FeedbackView
            key={`${route.toolId ?? ''}:${route.intent ?? ''}`}
            initialToolId={route.toolId}
            initialIntent={route.intent}
          />
        )}
      </main>

      <Footer />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigateTo}
        onOpenPrivacy={() => setPrivacyOpen(true)}
        onToggleTheme={handleToggleTheme}
      />

      <PrivacyInspectorDialog
        open={privacyOpen}
        audit={audit}
        onRefresh={refreshAudit}
        onClose={() => setPrivacyOpen(false)}
      />
    </div>
  );
}
