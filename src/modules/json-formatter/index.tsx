import { useId, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_FORMAT_OPTIONS,
  type FormatJsonOptions,
  type JsonInputMode,
  type JsonIndentOption,
  type JsonRootType,
  analyzeJsonText,
  buildExportFilename,
  buildJsonPath,
  formatBytesCompact,
  repairJsoncLikeText,
  treeNodeMatchesQuery,
} from './logic';
import './styles.css';

const SAMPLE_JSON = `{
  "service": "日々ツール (hibitool)",
  "localOnly": true,
  "version": "0.9.0",
  "user": {
    "displayName": "佐藤 花子",
    "role": "editor",
    "email": "hanako@example.co.jp"
  },
  "features": [
    { "id": 1, "name": "JSON整形・圧縮", "enabled": true },
    { "id": 2, "name": "構文エラー位置診断", "enabled": true },
    { "id": 3, "name": "ツリー検索とパスコピー", "enabled": true }
  ],
  "notes": null
}`;

const ROOT_TYPE_LABELS: Record<JsonRootType, string> = {
  object: 'オブジェクト { }',
  array: '配列 [ ]',
  string: '文字列',
  number: '数値',
  boolean: '真偽値',
  null: 'null',
};

type OutputViewMode = 'text' | 'tree';

const INITIAL_CHILDREN_LIMIT = 80;

interface JsonTreeNodeProps {
  nodeKey: string | number | null;
  value: unknown;
  pathSegments: ReadonlyArray<string | number>;
  depth: number;
  treeSignal: { version: number; expandAll: boolean };
  searchQuery: string;
  onCopyPath: (path: string) => void;
}

function JsonTreeNode({
  nodeKey,
  value,
  pathSegments,
  depth,
  treeSignal,
  searchQuery,
  onCopyPath,
}: JsonTreeNodeProps) {
  const isContainer = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);
  const [expanded, setExpanded] = useState(() => depth < 2);
  const [lastSignalVersion, setLastSignalVersion] = useState(treeSignal.version);
  const [childLimit, setChildLimit] = useState(INITIAL_CHILDREN_LIMIT);

  if (treeSignal.version !== lastSignalVersion) {
    setLastSignalVersion(treeSignal.version);
    setExpanded(treeSignal.expandAll);
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isEffectiveExpanded = normalizedQuery ? true : expanded;

  const fullPath = useMemo(() => buildJsonPath(pathSegments), [pathSegments]);

  const entries = useMemo(() => {
    if (!isContainer) return [] as Array<[string | number, unknown]>;
    if (isArray) {
      return (value as unknown[]).map((item, idx) => [idx, item] as [number, unknown]);
    }
    return Object.entries(value as Record<string, unknown>);
  }, [isArray, isContainer, value]);

  const filteredEntries = useMemo(() => {
    if (!normalizedQuery) return entries;
    return entries.filter(([childKey, childVal]) =>
      treeNodeMatchesQuery(childKey, childVal, normalizedQuery),
    );
  }, [entries, normalizedQuery]);

  const visibleEntries = filteredEntries.slice(0, childLimit);
  const remainingCount = filteredEntries.length - visibleEntries.length;

  function renderKeyPrefix() {
    if (nodeKey === null) {
      return <span className="jsonf-tree-index">$</span>;
    }
    if (typeof nodeKey === 'number') {
      return <span className="jsonf-tree-index">[{nodeKey}]</span>;
    }
    return <span className="jsonf-tree-key">&quot;{nodeKey}&quot;</span>;
  }

  function renderLeafValue(val: unknown) {
    if (val === null) {
      return <span className="jsonf-val-null">null</span>;
    }
    if (typeof val === 'string') {
      return <span className="jsonf-val-string">&quot;{val}&quot;</span>;
    }
    if (typeof val === 'number') {
      return <span className="jsonf-val-number">{String(val)}</span>;
    }
    if (typeof val === 'boolean') {
      return <span className="jsonf-val-boolean">{String(val)}</span>;
    }
    return <span>{String(val)}</span>;
  }

  if (!isContainer) {
    return (
      <li>
        <div className="jsonf-tree-row">
          <span className="jsonf-leaf-dot" aria-hidden="true">
            •
          </span>
          {renderKeyPrefix()}
          <span aria-hidden="true">:</span>
          {renderLeafValue(value)}
          <button
            type="button"
            className="jsonf-path-btn"
            onClick={() => onCopyPath(fullPath)}
            title={`${fullPath} をコピー`}
            aria-label={`${fullPath} の JSONPath をコピー`}
          >
            パス
          </button>
        </div>
      </li>
    );
  }

  const countLabel = isArray ? `[${entries.length}]` : `{${entries.length}}`;

  return (
    <li>
      <div className="jsonf-tree-row">
        <button
          type="button"
          className="jsonf-toggle-btn"
          aria-expanded={isEffectiveExpanded}
          aria-label={
            isEffectiveExpanded
              ? `${nodeKey === null ? 'ルート' : String(nodeKey)} を折りたたむ`
              : `${nodeKey === null ? 'ルート' : String(nodeKey)} を展開する`
          }
          onClick={() => setExpanded((prev) => !prev)}
        >
          {isEffectiveExpanded ? '−' : '+'}
        </button>
        {renderKeyPrefix()}
        <span aria-hidden="true">:</span>
        <span className="jsonf-meta-badge">{countLabel}</span>
        <button
          type="button"
          className="jsonf-path-btn"
          onClick={() => onCopyPath(fullPath)}
          title={`${fullPath} をコピー`}
          aria-label={`${fullPath} の JSONPath をコピー`}
        >
          パス
        </button>
      </div>

      {isEffectiveExpanded && (
        <ul className="jsonf-tree-children">
          {visibleEntries.length === 0 ? (
            <li className="field-hint" style={{ paddingBlock: '0.2rem' }}>
              {entries.length === 0 ? '（空）' : '検索条件に一致する項目はありません'}
            </li>
          ) : (
            visibleEntries.map(([childKey, childVal]) => (
              <JsonTreeNode
                key={String(childKey)}
                nodeKey={childKey}
                value={childVal}
                pathSegments={[...pathSegments, childKey]}
                depth={depth + 1}
                treeSignal={treeSignal}
                searchQuery={searchQuery}
                onCopyPath={onCopyPath}
              />
            ))
          )}
          {remainingCount > 0 && (
            <li>
              <button
                type="button"
                className="btn btn-sm"
                style={{ marginBlock: '0.25rem' }}
                onClick={() => setChildLimit((prev) => prev + INITIAL_CHILDREN_LIMIT)}
              >
                さらに {Math.min(remainingCount, INITIAL_CHILDREN_LIMIT)} 件を表示（残り{' '}
                {remainingCount.toLocaleString()} 件）
              </button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

export function JsonFormatterTool() {
  const fileInputId = useId();
  const inputId = useId();
  const outputId = useId();
  const indentId = useId();
  const sortKeysId = useId();
  const escapeUnicodeId = useId();
  const jsonlToArrayId = useId();
  const treeSearchId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState('');
  const [sourceFileName, setSourceFileName] = useState<string | null>(null);
  const [options, setOptions] = useState<FormatJsonOptions>(DEFAULT_FORMAT_OPTIONS);
  const [outputView, setOutputView] = useState<OutputViewMode>('text');
  const [treeSearch, setTreeSearch] = useState('');
  const [treeSignal, setTreeSignal] = useState({ version: 0, expandAll: false });
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const analysis = useMemo(() => analyzeJsonText(rawText, options), [rawText, options]);

  async function handleFileLoad(file: File | null) {
    if (!file) return;
    try {
      const content = await file.text();
      const lower = file.name.toLowerCase();
      const isJsonlFile = lower.endsWith('.jsonl') || lower.endsWith('.ndjson');
      setRawText(content);
      setSourceFileName(file.name);
      if (isJsonlFile) {
        setOptions((prev) => ({ ...prev, mode: 'jsonl' }));
      }
      setStatusMessage(`${file.name} を読み込みました（ブラウザ内のみで処理されます）。`);
    } catch {
      setStatusMessage('ファイルの読み込みに失敗しました。テキスト形式の JSON を選択してください。');
    }
  }

  function handleLoadSample() {
    setRawText(SAMPLE_JSON);
    setSourceFileName('sample.json');
    setOptions((prev) => ({ ...prev, mode: 'json' }));
    setStatusMessage('サンプル JSON を読み込みました。');
  }

  function handleClear() {
    setRawText('');
    setSourceFileName(null);
    setTreeSearch('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setStatusMessage('入力内容をクリアしました。');
  }

  function handleRepairJsonc() {
    const repaired = repairJsoncLikeText(rawText);
    setRawText(repaired);
    setStatusMessage('コメント（//, /* */）と末尾カンマを除去して修復しました。');
  }

  function handleSwitchToJsonl() {
    setOptions((prev) => ({ ...prev, mode: 'jsonl' }));
    setStatusMessage('入力モードを「JSONL (NDJSON)」に切り替えました。');
  }

  function handleApplyFormattedToInput() {
    if (analysis.status !== 'valid') return;
    setRawText(analysis.formatted);
    setStatusMessage('整形後の JSON を入力欄に反映しました。');
  }

  async function handleCopyFormatted() {
    if (analysis.status !== 'valid') return;
    try {
      await navigator.clipboard.writeText(analysis.formatted);
      setStatusMessage('整形結果をクリップボードにコピーしました。');
    } catch {
      setStatusMessage('コピーに失敗しました。出力欄のテキストを選択してコピーしてください。');
    }
  }

  async function handleCopyPath(path: string) {
    try {
      await navigator.clipboard.writeText(path);
      setStatusMessage(`JSONPath「${path}」をコピーしました。`);
    } catch {
      setStatusMessage(`JSONPath: ${path}`);
    }
  }

  function handleDownload() {
    if (analysis.status !== 'valid') return;
    const filename = buildExportFilename(sourceFileName, options.mode, options.jsonlToArray);
    const blob = new Blob([analysis.formatted], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage(`${filename} をダウンロードしました。`);
  }

  return (
    <div className="stack-md">
      <p className="callout callout-safe">
        入力した JSON やログファイルはブラウザ内メモリだけで解析・整形され、外部サーバーへ送信・保存されることは一切ありません。API レスポンスや設定ファイルも安全に確認できます。
      </p>

      <div
        className={`dropzone${isDragging ? ' is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = e.dataTransfer.files?.[0] ?? null;
          void handleFileLoad(dropped);
        }}
      >
        <input
          ref={fileInputRef}
          id={fileInputId}
          type="file"
          accept=".json,.jsonl,.ndjson,.jsonc,.txt,application/json,text/plain"
          className="visually-hidden"
          onChange={(e) => {
            const selected = e.target.files?.[0] ?? null;
            void handleFileLoad(selected);
          }}
        />
        <p className="field-label">
          {sourceFileName
            ? `読み込み中: ${sourceFileName}`
            : 'JSON / JSONL ファイルをドロップ、または選択して読み込み'}
        </p>
        <div className="pill-row">
          <label htmlFor={fileInputId} className="btn btn-primary btn-sm">
            ファイルを選ぶ
          </label>
          <button type="button" className="btn btn-subtle btn-sm" onClick={handleLoadSample}>
            サンプルJSONで試す
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleClear}
            disabled={!rawText && !sourceFileName}
          >
            クリア
          </button>
        </div>
      </div>

      <div className="jsonf-toolbar">
        <div className="jsonf-tabs-wrap">
          <div className="mode-tabs" role="group" aria-label="入力フォーマット">
            <button
              type="button"
              className="mode-tab"
              aria-pressed={options.mode === 'json'}
              onClick={() =>
                setOptions((prev) => ({ ...prev, mode: 'json' as JsonInputMode }))
              }
            >
              標準 JSON
            </button>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={options.mode === 'jsonl'}
              onClick={() =>
                setOptions((prev) => ({ ...prev, mode: 'jsonl' as JsonInputMode }))
              }
            >
              JSONL (NDJSON)
            </button>
          </div>
        </div>

        <div className="controls-row">
          <div className="field" style={{ minInlineSize: '10rem' }}>
            <label htmlFor={indentId} className="field-label">
              整形スタイル
            </label>
            <select
              id={indentId}
              className="select"
              value={options.indent}
              onChange={(e) =>
                setOptions((prev) => ({
                  ...prev,
                  indent: e.target.value as JsonIndentOption,
                }))
              }
            >
              <option value="2">2 スペース整形</option>
              <option value="4">4 スペース整形</option>
              <option value="tab">タブ（Tab）整形</option>
              <option value="minify">1行に圧縮（Minify）</option>
            </select>
          </div>
        </div>
      </div>

      <div className="pill-row pill-row-start">
        <label htmlFor={sortKeysId} className="checkbox-label">
          <input
            id={sortKeysId}
            type="checkbox"
            checked={options.sortKeys}
            onChange={(e) =>
              setOptions((prev) => ({ ...prev, sortKeys: e.target.checked }))
            }
          />
          <span>キーをアルファベット順にソート</span>
        </label>
        <label htmlFor={escapeUnicodeId} className="checkbox-label">
          <input
            id={escapeUnicodeId}
            type="checkbox"
            checked={options.escapeUnicode}
            onChange={(e) =>
              setOptions((prev) => ({ ...prev, escapeUnicode: e.target.checked }))
            }
          />
          <span>日本語等を \uXXXX にエスケープ</span>
        </label>
        {options.mode === 'jsonl' && (
          <label htmlFor={jsonlToArrayId} className="checkbox-label">
            <input
              id={jsonlToArrayId}
              type="checkbox"
              checked={options.jsonlToArray}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, jsonlToArray: e.target.checked }))
              }
            />
            <span>JSON 配列 [ ... ] にまとめて整形</span>
          </label>
        )}
      </div>

      {analysis.status === 'error' && (
        <div className="jsonf-error-box" role="alert">
          <p className="jsonf-error-title">
            構文エラー（{analysis.line}行目 {analysis.column}列目）: {analysis.message}
          </p>
          <p className="jsonf-error-hint">{analysis.hint}</p>
          {analysis.lineText !== '' && (
            <pre className="jsonf-code-snippet" aria-label="エラー箇所の周辺コード">
              <code>
                {`${String(analysis.line).padStart(3, ' ')} | ${analysis.lineText}\n`}
                <span className="jsonf-caret-line">
                  {`    | ${' '.repeat(analysis.pointerColumn)}^`}
                </span>
              </code>
            </pre>
          )}
          <div className="pill-row pill-row-start">
            {analysis.canAutoRepairJsonc && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleRepairJsonc}
              >
                コメント・末尾カンマを除去して修復
              </button>
            )}
            {analysis.looksLikeJsonl && options.mode === 'json' && (
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={handleSwitchToJsonl}
              >
                JSONL (NDJSON) モードに切り替える
              </button>
            )}
          </div>
        </div>
      )}

      <div className="jsonf-io-grid">
        <div className="field">
          <label htmlFor={inputId} className="field-label">
            元の JSON / JSONL テキスト
          </label>
          <textarea
            id={inputId}
            className="textarea jsonf-textarea"
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (!e.target.value) {
                setSourceFileName(null);
              }
              if (statusMessage) setStatusMessage('');
            }}
            placeholder='{"key": "value"} 形式の JSON や、\uXXXX を含む API レスポンスを貼り付けてください'
            spellCheck={false}
          />
        </div>

        <div className="field">
          <div className="jsonf-toolbar">
            <div className="mode-tabs" role="group" aria-label="出力表示切り替え">
              <button
                type="button"
                className="mode-tab"
                aria-pressed={outputView === 'text'}
                onClick={() => setOutputView('text')}
              >
                整形テキスト
              </button>
              <button
                type="button"
                className="mode-tab"
                aria-pressed={outputView === 'tree'}
                onClick={() => setOutputView('tree')}
              >
                ツリー表示
              </button>
            </div>
            <div className="pill-row pill-row-start">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleCopyFormatted()}
                disabled={analysis.status !== 'valid'}
              >
                結果をコピー
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleDownload}
                disabled={analysis.status !== 'valid'}
              >
                保存
              </button>
            </div>
          </div>

          {outputView === 'text' ? (
            <>
              <label htmlFor={outputId} className="visually-hidden">
                整形結果の JSON テキスト
              </label>
              <textarea
                id={outputId}
                className="textarea jsonf-textarea"
                readOnly
                value={analysis.status === 'valid' ? analysis.formatted : ''}
                placeholder="有効な JSON を入力すると、整形・デコードされた結果がここに表示されます"
                spellCheck={false}
              />
            </>
          ) : (
            <div className="stack-sm" style={{ minInlineSize: 0 }}>
              <div className="controls-row">
                <div className="field" style={{ flex: '1 1 11rem', minInlineSize: 0 }}>
                  <label htmlFor={treeSearchId} className="visually-hidden">
                    ツリー内のキーまたは値を検索
                  </label>
                  <input
                    id={treeSearchId}
                    type="search"
                    className="input"
                    value={treeSearch}
                    onChange={(e) => setTreeSearch(e.target.value)}
                    placeholder="キー名や値で絞り込み…"
                  />
                </div>
                <div className="pill-row pill-row-start">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={analysis.status !== 'valid'}
                    onClick={() =>
                      setTreeSignal((prev) => ({
                        version: prev.version + 1,
                        expandAll: true,
                      }))
                    }
                  >
                    すべて展開
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={analysis.status !== 'valid'}
                    onClick={() =>
                      setTreeSignal((prev) => ({
                        version: prev.version + 1,
                        expandAll: false,
                      }))
                    }
                  >
                    折りたたむ
                  </button>
                </div>
              </div>

              {analysis.status === 'valid' ? (
                <div className="jsonf-tree-shell" aria-label="JSON ツリービュー">
                  <ul className="jsonf-tree-list">
                    <JsonTreeNode
                      nodeKey={null}
                      value={analysis.value}
                      pathSegments={[]}
                      depth={0}
                      treeSignal={treeSignal}
                      searchQuery={treeSearch}
                      onCopyPath={(path) => void handleCopyPath(path)}
                    />
                  </ul>
                </div>
              ) : (
                <div className="empty-state">
                  <p>有効な JSON を入力すると、折りたたみ可能なツリー構造で表示されます。</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {analysis.status === 'valid' && (
        <div className="pill-row pill-row-start">
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={handleApplyFormattedToInput}
          >
            整形結果を左の入力欄に反映
          </button>
        </div>
      )}

      <div className="stats-grid" aria-label="JSON 解析サマリー">
        <div className="stat-tile stat-primary">
          <span className="stat-label">ルート型 / 状態</span>
          <span className="stat-value" style={{ fontSize: '1.05rem', lineHeight: 1.35 }}>
            {analysis.status === 'valid'
              ? analysis.mode === 'jsonl'
                ? `JSONL (${analysis.lineCount}行)`
                : ROOT_TYPE_LABELS[analysis.stats.rootType]
              : analysis.status === 'error'
                ? `エラー (${analysis.line}:${analysis.column})`
                : '待機中'}
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">キー数 / ノード数</span>
          <span className="stat-value" style={{ fontSize: '1.18rem' }}>
            {analysis.status === 'valid'
              ? `${analysis.stats.keyCount.toLocaleString()} / ${analysis.stats.totalNodes.toLocaleString()}`
              : '—'}
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">最大ネスト深度</span>
          <span className="stat-value">
            {analysis.status === 'valid' ? `${analysis.stats.maxDepth} 階層` : '—'}
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">サイズ (入力 → 出力)</span>
          <span className="stat-value" style={{ fontSize: '1.02rem', lineHeight: 1.35 }}>
            {analysis.status === 'valid'
              ? `${formatBytesCompact(analysis.stats.inputBytes)} → ${formatBytesCompact(analysis.stats.outputBytes)}`
              : '—'}
          </span>
        </div>
      </div>

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
