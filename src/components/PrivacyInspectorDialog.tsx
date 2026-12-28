import { useEffect, useRef } from 'react';
import type { PrivacyAuditSummary } from '../utils/privacyMonitor';

interface PrivacyInspectorDialogProps {
  open: boolean;
  audit: PrivacyAuditSummary;
  onRefresh: () => void;
  onClose: () => void;
}

export function PrivacyInspectorDialog({
  open,
  audit,
  onRefresh,
  onClose,
}: PrivacyInspectorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      onRefresh();
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, onRefresh]);

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="privacy-dialog-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <div className="stack-sm" style={{ gap: '0.15rem' }}>
          <h2 id="privacy-dialog-title">ゼロ送信ライブ検証</h2>
          <p className="field-hint">
            ブラウザの <code>Performance API</code> から実測した読み込み履歴です。
          </p>
        </div>
        <form method="dialog">
          <button type="submit" className="btn btn-sm">
            閉じる
          </button>
        </form>
      </div>

      <div className="dialog-body">
        <div className="stats-grid">
          <div className={`stat-tile ${audit.externalCount === 0 ? 'stat-primary' : ''}`}>
            <span className="stat-label">外部オリジン送信</span>
            <span className="stat-value">{audit.externalCount} 件</span>
          </div>
          <div className="stat-tile">
            <span className="stat-label">ローカル / 同一オリジン</span>
            <span className="stat-value">{audit.localCount} 件</span>
          </div>
          <div className="stat-tile">
            <span className="stat-label">接続状態</span>
            <span className="stat-value" style={{ fontSize: '1.1rem' }}>
              {isOnline ? 'オンライン' : 'オフラインOK'}
            </span>
          </div>
        </div>

        <p className="callout callout-safe">
          {audit.externalCount === 0
            ? '現在このタブでは外部ドメインへの通信は 1 件も記録されていません。ツールへの入力データはお使いの端末内でのみ処理されています。'
            : '外部オリジンへのリソース読み込みが検出されました（ご意見フォーム埋め込み表示中は Googleフォーム のみ読み込まれます）。'}
        </p>

        <div className="audit-table-wrap">
          <table className="audit-table">
            <thead>
              <tr>
                <th scope="col">リソース</th>
                <th scope="col">種別</th>
                <th scope="col">判定</th>
              </tr>
            </thead>
            <tbody>
              {audit.items.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-muted">
                    記録されたリソースはありません。
                  </td>
                </tr>
              ) : (
                audit.items.map((item, idx) => (
                  <tr key={`${item.name}-${idx}`}>
                    <td className="font-mono" style={{ overflowWrap: 'anywhere' }}>
                      {item.displayPath}
                    </td>
                    <td>{item.initiatorType}</td>
                    <td>
                      <span
                        className={`verdict-pill ${item.classification === 'external' ? 'is-external' : ''}`}
                      >
                        {item.classification === 'external' ? '外部' : 'ローカル'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="dialog-footer">
        <span className="font-mono tabular-nums">最終計測: {audit.checkedAt}</span>
        <button type="button" className="btn btn-sm" onClick={onRefresh}>
          今すぐ再計測
        </button>
      </div>
    </dialog>
  );
}
