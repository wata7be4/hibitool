import { useEffect, useMemo, useRef, useState } from 'react';
import { TOOL_MODULES } from '../modules/registry';
import { SearchIcon } from './Icon';

interface CommandItem {
  id: string;
  label: string;
  sub: string;
  keywords: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (hash: string) => void;
  onOpenPrivacy: () => void;
  onToggleTheme: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onOpenPrivacy,
  onToggleTheme,
}: CommandPaletteProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const toolItems: CommandItem[] = TOOL_MODULES.map((mod) => ({
      id: `tool:${mod.id}`,
      label: mod.name,
      sub: mod.shortDescription,
      keywords: [mod.id, mod.name, mod.shortDescription, ...mod.keywords].join(' ').toLowerCase(),
      action: () => onNavigate(`#/tool/${encodeURIComponent(mod.id)}`),
    }));

    const quickActions: CommandItem[] = [
      {
        id: 'nav:home',
        label: '道具箱トップへ戻る',
        sub: '全ツール一覧とステータスを表示',
        keywords: 'home top 道具箱 ホーム',
        action: () => onNavigate('#/'),
      },
      {
        id: 'nav:evolution',
        label: '進化ログを開く',
        sub: '毎朝2:00の更新履歴を見る',
        keywords: 'evolution log history 進化ログ 履歴',
        action: () => onNavigate('#/evolution'),
      },
      {
        id: 'nav:feedback',
        label: 'ご意見・機能リクエストを送る',
        sub: '埋め込みフォームを開く',
        keywords: 'feedback form request ご意見 要望 フォーム',
        action: () => onNavigate('#/feedback'),
      },
      {
        id: 'act:privacy',
        label: 'ゼロ送信ライブ検証を開く',
        sub: 'ブラウザ実測の通信履歴を確認',
        keywords: 'privacy audit network 送信ゼロ プライバシー',
        action: () => onOpenPrivacy(),
      },
      {
        id: 'act:theme',
        label: 'ライト / ダークテーマを切り替え',
        sub: 'カラー配色を切り替える',
        keywords: 'theme dark light テーマ ダーク ライト',
        action: () => onToggleTheme(),
      },
    ];

    const all = [...toolItems, ...quickActions];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q) ||
        item.keywords.includes(q),
    );
  }, [query, onNavigate, onOpenPrivacy, onToggleTheme]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setQuery('');
      setActiveIndex(0);
      dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function executeItem(item: CommandItem | undefined) {
    if (!item) return;
    onClose();
    item.action();
  }

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-label="クイック検索コマンドパレット"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="cmd-input-bar">
        <SearchIcon />
        <input
          ref={inputRef}
          type="search"
          className="cmd-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ツール名・キーワード・操作を検索…（例: qr, 画像, テーマ）"
          aria-label="ツールや操作を検索"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) =>
                items.length ? (prev - 1 + items.length) % items.length : 0,
              );
            } else if (e.key === 'Enter' && items[activeIndex]) {
              e.preventDefault();
              executeItem(items[activeIndex]);
            }
          }}
        />
        <form method="dialog">
          <button type="submit" className="btn btn-sm">
            Esc
          </button>
        </form>
      </div>

      <div className="cmd-list" role="listbox" aria-label="検索候補">
        {items.length === 0 ? (
          <p className="field-hint" style={{ padding: '1rem' }}>
            一致するツールや操作が見つかりませんでした。
          </p>
        ) : (
          items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              className={`cmd-item ${idx === activeIndex ? 'is-active' : ''}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => executeItem(item)}
            >
              <div className="stack-sm" style={{ gap: '0.1rem' }}>
                <span style={{ fontWeight: 650, fontSize: '0.9rem' }}>{item.label}</span>
                <span className="cmd-item-sub">{item.sub}</span>
              </div>
              <span aria-hidden="true" style={{ fontSize: '0.82rem' }}>
                ↵
              </span>
            </button>
          ))
        )}
      </div>

      <div className="dialog-footer">
        <span>↑↓ で選択 · Enter で実行 · Esc で閉じる</span>
        <kbd>⌘K / Ctrl+K</kbd>
      </div>
    </dialog>
  );
}
