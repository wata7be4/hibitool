import { useId, useMemo, useState } from 'react';
import {
  DEFAULT_DIFF_OPTIONS,
  type DiffLine,
  type DiffOptions,
  computeTextDiff,
  formatUnifiedDiff,
} from './logic';
import './styles.css';

type ViewMode = 'unified' | 'split';

const SAMPLE_BEFORE = `【リモートワーク運用ルール（案）】
1. 始業時は 9:30 までにチャットへ連絡する。
2. 社外秘の文章や個人情報は外部サービスへ貼り付けない。
3. 週次ミーティングは毎週木曜 14:00 から実施する。
4. 連絡先: support@example.com`;

const SAMPLE_AFTER = `【リモートワーク運用ルール（改訂版）】
1. 始業時は 9:00 までにチャットへ連絡する。
2. 社外秘の文章や個人情報は外部サービスへ送信・貼り付けしない。
3. 週次ミーティングは毎週金曜 14:00 からオンラインで実施する。
4. 緊急時はチーム責任者へ直接連絡すること。`;

function renderLineContent(line: DiffLine) {
  if (!line.inline || line.inline.length === 0) {
    return line.text === '' ? '\u200B' : line.text;
  }

  return line.inline.map((seg, idx) => {
    if (seg.type === 'add') {
      return (
        <ins key={idx} className="diff-inline-ins">
          {seg.text}
        </ins>
      );
    }
    if (seg.type === 'remove') {
      return (
        <del key={idx} className="diff-inline-del">
          {seg.text}
        </del>
      );
    }
    return <span key={idx}>{seg.text}</span>;
  });
}

export function TextDiffTool() {
  const beforeId = useId();
  const afterId = useId();
  const trimId = useId();
  const blankId = useId();
  const caseId = useId();
  const onlyChangesId = useId();

  const [beforeText, setBeforeText] = useState('');
  const [afterText, setAfterText] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('unified');
  const [options, setOptions] = useState<DiffOptions>(DEFAULT_DIFF_OPTIONS);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const diff = useMemo(
    () => computeTextDiff(beforeText, afterText, options),
    [beforeText, afterText, options],
  );

  const hasInput = beforeText.length > 0 || afterText.length > 0;

  const visibleUnifiedLines = useMemo(
    () => (onlyChanges ? diff.lines.filter((line) => line.type !== 'equal') : diff.lines),
    [diff.lines, onlyChanges],
  );

  const visibleSplitRows = useMemo(
    () => (onlyChanges ? diff.sideBySide.filter((row) => row.kind !== 'equal') : diff.sideBySide),
    [diff.sideBySide, onlyChanges],
  );

  function handleLoadSample() {
    setBeforeText(SAMPLE_BEFORE);
    setAfterText(SAMPLE_AFTER);
    setStatusMessage('サンプル文章（運用ルールの改訂例）を読み込みました。');
  }

  function handleSwap() {
    setBeforeText(afterText);
    setAfterText(beforeText);
    setStatusMessage('変更前と変更後のテキストを入れ替えました。');
  }

  function handleClear() {
    setBeforeText('');
    setAfterText('');
    setStatusMessage('入力をクリアしました。');
  }

  async function handleCopyUnified() {
    const unified = formatUnifiedDiff(diff);
    if (!unified) return;
    try {
      await navigator.clipboard.writeText(unified);
      setStatusMessage('Unified Diff 形式をクリップボードにコピーしました。');
    } catch {
      setStatusMessage('コピーに失敗しました。ブラウザの権限をご確認ください。');
    }
  }

  return (
    <div className="stack-md">
      <p className="callout callout-safe">
        入力した文章はブラウザ内のメモリだけで比較されるため、契約書・下書き・設定ファイルなども外部サーバーへ一切送信されません。
      </p>

      <div className="breadcrumb-row">
        <div className="mode-tabs" role="group" aria-label="差分表示形式">
          <button
            type="button"
            className="mode-tab"
            aria-pressed={viewMode === 'unified'}
            onClick={() => setViewMode('unified')}
          >
            統合ビュー
          </button>
          <button
            type="button"
            className="mode-tab"
            aria-pressed={viewMode === 'split'}
            onClick={() => setViewMode('split')}
          >
            左右比較
          </button>
        </div>

        <div className="pill-row pill-row-start">
          <button type="button" className="btn btn-subtle btn-sm" onClick={handleLoadSample}>
            サンプル文章で試す
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleSwap}
            disabled={!hasInput}
          >
            前後を入れ替え
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void handleCopyUnified()}
            disabled={!hasInput}
          >
            Diff コピー
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleClear}
            disabled={!hasInput}
          >
            クリア
          </button>
        </div>
      </div>

      <div className="diff-inputs-grid">
        <div className="field">
          <label htmlFor={beforeId} className="field-label">
            変更前（Before）
          </label>
          <textarea
            id={beforeId}
            className="textarea diff-textarea"
            value={beforeText}
            onChange={(e) => {
              setBeforeText(e.target.value);
              if (statusMessage) setStatusMessage('');
            }}
            placeholder="比較元のテキストを入力または貼り付け"
          />
        </div>

        <div className="field">
          <label htmlFor={afterId} className="field-label">
            変更後（After）
          </label>
          <textarea
            id={afterId}
            className="textarea diff-textarea"
            value={afterText}
            onChange={(e) => {
              setAfterText(e.target.value);
              if (statusMessage) setStatusMessage('');
            }}
            placeholder="比較先のテキストを入力または貼り付け"
          />
        </div>
      </div>

      <div className="diff-options-row" role="group" aria-label="比較オプション">
        <label htmlFor={trimId} className="checkbox-label">
          <input
            id={trimId}
            type="checkbox"
            checked={options.ignoreEdgeWhitespace}
            onChange={(e) =>
              setOptions((prev) => ({ ...prev, ignoreEdgeWhitespace: e.target.checked }))
            }
          />
          <span>行頭・行末の空白を無視</span>
        </label>

        <label htmlFor={blankId} className="checkbox-label">
          <input
            id={blankId}
            type="checkbox"
            checked={options.ignoreBlankLines}
            onChange={(e) =>
              setOptions((prev) => ({ ...prev, ignoreBlankLines: e.target.checked }))
            }
          />
          <span>空行を無視</span>
        </label>

        <label htmlFor={caseId} className="checkbox-label">
          <input
            id={caseId}
            type="checkbox"
            checked={options.ignoreCase}
            onChange={(e) =>
              setOptions((prev) => ({ ...prev, ignoreCase: e.target.checked }))
            }
          />
          <span>大文字・小文字を区別しない</span>
        </label>

        <label htmlFor={onlyChangesId} className="checkbox-label">
          <input
            id={onlyChangesId}
            type="checkbox"
            checked={onlyChanges}
            onChange={(e) => setOnlyChanges(e.target.checked)}
          />
          <span>差分のある行のみ表示</span>
        </label>
      </div>

      <div className="stats-grid" aria-label="差分サマリー">
        <div className="stat-tile stat-primary">
          <span className="stat-label">変更箇所</span>
          <span className="stat-value">{diff.stats.changedBlocks.toLocaleString()}件</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">追加行 (+)</span>
          <span className="stat-value">{diff.stats.addedLines.toLocaleString()}行</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">削除行 (-)</span>
          <span className="stat-value">{diff.stats.removedLines.toLocaleString()}行</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">一致行</span>
          <span className="stat-value">{diff.stats.equalLines.toLocaleString()}行</span>
        </div>
      </div>

      {diff.usedFallbackAlgorithm && (
        <p className="callout">
          行数が大きいため、ブラウザ負荷を抑える高速同期モードで差分を計算しました。
        </p>
      )}

      {!hasInput ? (
        <div className="empty-state">
          <p>変更前と変更後の文章を入力すると、行単位と文字単位の差分がここに表示されます。</p>
        </div>
      ) : (
        <>
          {diff.stats.isIdentical && (
            <p className="callout callout-safe" role="status">
              現在の比較条件では差分はありません（内容が一致しています）。
            </p>
          )}

          {onlyChanges && diff.stats.isIdentical ? null : (
            <div className="diff-viewer" aria-label="差分結果">
              {viewMode === 'unified' ? (
                <div className="diff-unified-list">
                  {visibleUnifiedLines.map((line, index) => {
                    const sigil =
                      line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' ';
                    const rowClass =
                      line.type === 'add'
                        ? 'is-add'
                        : line.type === 'remove'
                          ? 'is-remove'
                          : '';
                    return (
                      <div key={index} className={`diff-line-row ${rowClass}`}>
                        <span className="diff-lnum" aria-label="旧行番号">
                          {line.oldLineNumber ?? ''}
                        </span>
                        <span className="diff-lnum" aria-label="新行番号">
                          {line.newLineNumber ?? ''}
                        </span>
                        <span className="diff-sigil" aria-hidden="true">
                          {sigil}
                        </span>
                        <span className="diff-code">{renderLineContent(line)}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="diff-split-list">
                  {visibleSplitRows.map((row, index) => (
                    <div key={index} className="diff-split-row">
                      <div
                        className={`diff-split-cell ${
                          row.left
                            ? row.left.type === 'remove'
                              ? 'is-remove'
                              : ''
                            : 'is-empty'
                        }`}
                      >
                        <span className="diff-lnum" aria-label="旧行番号">
                          {row.left?.oldLineNumber ?? ''}
                        </span>
                        <span className="diff-sigil" aria-hidden="true">
                          {row.left ? (row.left.type === 'remove' ? '-' : ' ') : ''}
                        </span>
                        <span className="diff-code">
                          {row.left ? renderLineContent(row.left) : '\u200B'}
                        </span>
                      </div>

                      <div
                        className={`diff-split-cell ${
                          row.right
                            ? row.right.type === 'add'
                              ? 'is-add'
                              : ''
                            : 'is-empty'
                        }`}
                      >
                        <span className="diff-lnum" aria-label="新行番号">
                          {row.right?.newLineNumber ?? ''}
                        </span>
                        <span className="diff-sigil" aria-hidden="true">
                          {row.right ? (row.right.type === 'add' ? '+' : ' ') : ''}
                        </span>
                        <span className="diff-code">
                          {row.right ? renderLineContent(row.right) : '\u200B'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
