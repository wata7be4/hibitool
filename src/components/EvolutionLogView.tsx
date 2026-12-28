import { useEffect, useState } from 'react';
import type { EvolutionActionType, EvolutionEntry } from '../types/evolution';

const ACTION_LABELS: Record<EvolutionActionType, string> = {
  init: '初期公開',
  add: '新規追加',
  improve: '改善',
  fix: '不具合修正',
  remove: '整理・削除',
};

function getActionBadgeClass(actionType: EvolutionActionType): string {
  if (actionType === 'fix') return 'action-badge action-fix';
  if (actionType === 'remove') return 'action-badge action-remove';
  return 'action-badge';
}

export function EvolutionLogView() {
  const [entries, setEntries] = useState<EvolutionEntry[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const controller = new AbortController();
    fetch('./evolution-log.json', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json() as Promise<EvolutionEntry[]>;
      })
      .then((data) => {
        if (!Array.isArray(data)) {
          throw new Error('Invalid evolution log format');
        }
        setEntries(data);
        setState('ready');
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setState('error');
      });

    return () => controller.abort();
  }, []);

  return (
    <section className="stack-md" aria-labelledby="evolution-heading">
      <div className="stack-sm">
        <a href="#/" className="text-sm">
          ← 道具箱に戻る
        </a>
        <h1 id="evolution-heading">進化ログ</h1>
        <p className="text-muted">
          毎朝 2:00（JST）頃の自動更新と、手動メンテナンスの履歴です。同一オリジンの{' '}
          <code>evolution-log.json</code> から読み込んで表示しています。
        </p>
      </div>

      {state === 'loading' && (
        <p className="callout" role="status" aria-live="polite">
          進化ログを読み込んでいます…
        </p>
      )}

      {state === 'error' && (
        <p className="callout callout-danger" role="alert">
          進化ログの読み込みに失敗しました。時間をおいて再読み込みしてください。
        </p>
      )}

      {state === 'ready' && entries.length === 0 && (
        <p className="callout">まだ進化ログが登録されていません。</p>
      )}

      {state === 'ready' && entries.length > 0 && (
        <ol className="timeline">
          {entries.map((entry) => (
            <li
              key={`${entry.date}-${entry.version}-${entry.title}`}
              className="timeline-item"
            >
              <div className="timeline-meta">
                <time className="timeline-date" dateTime={entry.date}>
                  {entry.date}
                </time>
                <span>v{entry.version}</span>
                <span className={getActionBadgeClass(entry.actionType)}>
                  {ACTION_LABELS[entry.actionType] ?? entry.actionType}
                </span>
                {entry.feedbackRef && <span>反映元: {entry.feedbackRef}</span>}
              </div>
              <h2>{entry.title}</h2>
              <p className="text-muted">{entry.summary}</p>
              {entry.touchedModules.length > 0 && (
                <div className="module-tags" aria-label="対象モジュール">
                  {entry.touchedModules.map((mod) => (
                    <span key={mod} className="module-tag">
                      {mod}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
