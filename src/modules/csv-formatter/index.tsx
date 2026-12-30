import { useId, useMemo, useRef, useState } from 'react';
import {
  type Delimiter,
  type DetectedEncoding,
  type EncodingChoice,
  type OutputFormat,
  type SortSpec,
  buildExportFilename,
  createUtf8BomCsvBlobParts,
  decodeCsvBytes,
  detectDelimiter,
  filterAndSortRows,
  formatConvertedOutput,
  parseCsvTable,
} from './logic';

const SAMPLE_CSV = `社員番号,氏名,部署,利用ツール,月額(円),備考
E-101,佐藤 花子,総務部,"PDF変換, QR生成",1200,Excelの文字化け対策
E-102,鈴木 一郎,開発部,テキスト差分比較,2400,"複数行の
メモにも対応"
E-103,高橋 美咲,広報部,推し活カレンダー,980,"引用符 ""UTF-8"" テスト"
E-104,田中 健太,企画部,個人情報マスキング,1850,社内共有前の下処理`;

type DelimiterChoice = 'auto' | Delimiter;
type ViewMode = 'table' | 'convert';

const ENCODING_LABELS: Record<DetectedEncoding, string> = {
  'utf-8-bom': 'UTF-8 (BOM付)',
  'utf-8': 'UTF-8',
  shift_jis: 'Shift_JIS',
};

const DELIMITER_LABELS: Record<Delimiter, string> = {
  ',': 'カンマ (,)',
  '\t': 'タブ (TSV)',
  ';': 'セミコロン (;)',
};

const OUTPUT_FORMAT_LABELS: Record<OutputFormat, string> = {
  csv: 'CSV (カンマ区切り)',
  tsv: 'TSV (タブ区切り)',
  markdown: 'Markdown 表',
  'json-objects': 'JSON (オブジェクト配列)',
  'json-arrays': 'JSON (2次元配列)',
};

const PREVIEW_ROW_LIMIT = 300;

export function CsvFormatterTool() {
  const fileInputId = useId();
  const textareaId = useId();
  const encodingId = useId();
  const delimiterId = useId();
  const searchId = useId();
  const outputFormatId = useId();
  const outputTextId = useId();
  const hasHeaderId = useId();
  const trimCellsId = useId();
  const skipEmptyId = useId();
  const exportFilteredId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState('');
  const [sourceFileName, setSourceFileName] = useState<string | null>(null);
  const [rawBytes, setRawBytes] = useState<Uint8Array | null>(null);
  const [encodingChoice, setEncodingChoice] = useState<EncodingChoice>('auto');
  const [detectedEncoding, setDetectedEncoding] = useState<DetectedEncoding | null>(null);

  const [delimiterChoice, setDelimiterChoice] = useState<DelimiterChoice>('auto');
  const [hasHeader, setHasHeader] = useState(true);
  const [trimCells, setTrimCells] = useState(false);
  const [skipEmptyRows, setSkipEmptyRows] = useState(true);

  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortSpec, setSortSpec] = useState<SortSpec | null>(null);
  const [showAllRows, setShowAllRows] = useState(false);

  const [outputFormat, setOutputFormat] = useState<OutputFormat>('markdown');
  const [applyFilterToExport, setApplyFilterToExport] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const activeDelimiter = useMemo<Delimiter>(() => {
    if (delimiterChoice !== 'auto') return delimiterChoice;
    return detectDelimiter(rawText);
  }, [delimiterChoice, rawText]);

  const table = useMemo(
    () =>
      parseCsvTable(rawText, {
        delimiter: activeDelimiter,
        hasHeader,
        trimCells,
        skipEmptyRows,
      }),
    [rawText, activeDelimiter, hasHeader, trimCells, skipEmptyRows],
  );

  const visibleRows = useMemo(
    () => filterAndSortRows(table.rows, searchQuery, sortSpec),
    [table.rows, searchQuery, sortSpec],
  );

  const exportTable = useMemo(
    () =>
      applyFilterToExport
        ? { ...table, rows: visibleRows, totalRows: visibleRows.length }
        : table,
    [applyFilterToExport, table, visibleRows],
  );

  const convertedText = useMemo(
    () => formatConvertedOutput(exportTable, outputFormat, hasHeader),
    [exportTable, outputFormat, hasHeader],
  );

  const displayedRows = showAllRows
    ? visibleRows
    : visibleRows.slice(0, PREVIEW_ROW_LIMIT);

  async function handleFileLoad(file: File | null) {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const decoded = decodeCsvBytes(bytes, encodingChoice);
      setRawBytes(bytes);
      setSourceFileName(file.name);
      setDetectedEncoding(decoded.detectedEncoding);
      setRawText(decoded.text);
      setSortSpec(null);
      setShowAllRows(false);
      setStatusMessage(
        `${file.name} を読み込みました（判定文字コード: ${ENCODING_LABELS[decoded.detectedEncoding]}）。`,
      );
    } catch {
      setStatusMessage('ファイルの読み込みに失敗しました。テキスト形式の CSV / TSV を選択してください。');
    }
  }

  function handleEncodingChange(nextChoice: EncodingChoice) {
    setEncodingChoice(nextChoice);
    if (!rawBytes) return;
    const decoded = decodeCsvBytes(rawBytes, nextChoice);
    setDetectedEncoding(decoded.detectedEncoding);
    setRawText(decoded.text);
    setStatusMessage(
      `文字コードを ${ENCODING_LABELS[decoded.detectedEncoding]} で再デコードしました。`,
    );
  }

  function handleLoadSample() {
    setRawBytes(null);
    setSourceFileName('sample_tools.csv');
    setDetectedEncoding('utf-8');
    setDelimiterChoice('auto');
    setHasHeader(true);
    setRawText(SAMPLE_CSV);
    setSearchQuery('');
    setSortSpec(null);
    setShowAllRows(false);
    setStatusMessage('サンプル CSV を読み込みました。');
  }

  function handleClear() {
    setRawText('');
    setRawBytes(null);
    setSourceFileName(null);
    setDetectedEncoding(null);
    setSearchQuery('');
    setSortSpec(null);
    setShowAllRows(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setStatusMessage('入力内容をクリアしました。');
  }

  function handleToggleSort(columnIndex: number) {
    setSortSpec((prev) => {
      if (!prev || prev.columnIndex !== columnIndex) {
        return { columnIndex, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { columnIndex, direction: 'desc' };
      }
      return null;
    });
  }

  async function handleCopyOutput() {
    if (!convertedText) return;
    try {
      await navigator.clipboard.writeText(convertedText);
      setStatusMessage(`${OUTPUT_FORMAT_LABELS[outputFormat]} をクリップボードにコピーしました。`);
    } catch {
      setStatusMessage('コピーに失敗しました。テキストを選択して手動でコピーしてください。');
    }
  }

  function triggerBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleDownloadOutput() {
    if (!convertedText) return;
    const mime =
      outputFormat === 'json-objects' || outputFormat === 'json-arrays'
        ? 'application/json;charset=utf-8'
        : outputFormat === 'markdown'
          ? 'text/markdown;charset=utf-8'
          : outputFormat === 'tsv'
            ? 'text/tab-separated-values;charset=utf-8'
            : 'text/csv;charset=utf-8';
    const filename = buildExportFilename(sourceFileName, outputFormat);
    triggerBlobDownload(new Blob([convertedText], { type: mime }), filename);
    setStatusMessage(`${filename} をダウンロードしました。`);
  }

  function handleDownloadExcelBomCsv() {
    if (exportTable.columnCount === 0) return;
    const csvBody = formatConvertedOutput(exportTable, 'csv', hasHeader);
    const bomBytes = createUtf8BomCsvBlobParts(csvBody);
    const copy = new Uint8Array(bomBytes.byteLength);
    copy.set(bomBytes);
    const filename = buildExportFilename(sourceFileName, 'csv-bom');
    triggerBlobDownload(new Blob([copy], { type: 'text/csv;charset=utf-8' }), filename);
    setStatusMessage(
      `Excel 向け UTF-8（BOM付き）CSV（${filename}）をダウンロードしました。`,
    );
  }

  return (
    <div className="stack-md">
      <p className="callout callout-safe">
        読み込んだ CSV / TSV ファイルや貼り付けた表データはブラウザ内メモリだけで処理され、外部サーバーへ送信・保存されることは一切ありません。顧客名簿や明細の確認にも安全に使えます。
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
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          className="visually-hidden"
          onChange={(e) => {
            const selected = e.target.files?.[0] ?? null;
            void handleFileLoad(selected);
          }}
        />
        <p className="field-label">
          {sourceFileName
            ? `読み込み中: ${sourceFileName}`
            : 'CSV / TSV ファイルをドロップ、または選択（Shift_JIS 自動対応）'}
        </p>
        <div className="pill-row">
          <label htmlFor={fileInputId} className="btn btn-primary btn-sm">
            ファイルを選ぶ
          </label>
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={handleLoadSample}
          >
            サンプルCSVで試す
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

      <div className="controls-grid">
        <div className="field">
          <label htmlFor={encodingId} className="field-label">
            ファイル文字コード（再デコード可）
          </label>
          <select
            id={encodingId}
            className="select"
            value={encodingChoice}
            onChange={(e) => handleEncodingChange(e.target.value as EncodingChoice)}
          >
            <option value="auto">自動判定（UTF-8 / Shift_JIS）</option>
            <option value="utf-8">UTF-8</option>
            <option value="shift_jis">Shift_JIS（Excel / 古い業務CSV）</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor={delimiterId} className="field-label">
            区切り文字
          </label>
          <select
            id={delimiterId}
            className="select"
            value={delimiterChoice}
            onChange={(e) => setDelimiterChoice(e.target.value as DelimiterChoice)}
          >
            <option value="auto">
              自動判定（現在: {DELIMITER_LABELS[activeDelimiter]}）
            </option>
            <option value=",">カンマ (,)</option>
            <option value={'\t'}>タブ (TSV)</option>
            <option value=";">セミコロン (;)</option>
          </select>
        </div>
      </div>

      <div className="pill-row pill-row-start">
        <label htmlFor={hasHeaderId} className="checkbox-label">
          <input
            id={hasHeaderId}
            type="checkbox"
            checked={hasHeader}
            onChange={(e) => {
              setHasHeader(e.target.checked);
              setSortSpec(null);
            }}
          />
          <span>1行目をヘッダーとして扱う</span>
        </label>
        <label htmlFor={trimCellsId} className="checkbox-label">
          <input
            id={trimCellsId}
            type="checkbox"
            checked={trimCells}
            onChange={(e) => setTrimCells(e.target.checked)}
          />
          <span>セル前後の空白を除去</span>
        </label>
        <label htmlFor={skipEmptyId} className="checkbox-label">
          <input
            id={skipEmptyId}
            type="checkbox"
            checked={skipEmptyRows}
            onChange={(e) => setSkipEmptyRows(e.target.checked)}
          />
          <span>空行をスキップ</span>
        </label>
      </div>

      <div className="field">
        <label htmlFor={textareaId} className="field-label">
          CSV / TSV テキスト入力・貼り付け
        </label>
        <textarea
          id={textareaId}
          className="textarea input-mono"
          style={{ minBlockSize: '9.5rem' }}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setRawBytes(null);
            if (!e.target.value) {
              setSourceFileName(null);
              setDetectedEncoding(null);
            }
            if (statusMessage) setStatusMessage('');
          }}
          placeholder="ここに CSV や Excel からコピーしたタブ区切り（TSV）を貼り付けるか、上のボタンからファイルを選んでください"
        />
      </div>

      <div className="stats-grid" aria-label="解析サマリー">
        <div className="stat-tile stat-primary">
          <span className="stat-label">データ行数</span>
          <span className="stat-value">{table.totalRows.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">列数</span>
          <span className="stat-value">{table.columnCount.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">表示中 / 絞り込み</span>
          <span className="stat-value">{visibleRows.length.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">文字コード / 区切り</span>
          <span className="stat-value" style={{ fontSize: '0.96rem', lineHeight: 1.4 }}>
            {detectedEncoding ? ENCODING_LABELS[detectedEncoding] : 'テキスト入力'}
            <br />
            {DELIMITER_LABELS[activeDelimiter]}
          </span>
        </div>
      </div>

      {table.jaggedRowCount > 0 && (
        <p className="callout callout-warn">
          列数が先頭行と異なる行が {table.jaggedRowCount} 行見つかりました。区切り文字の指定や引用符（&quot;）の閉じ忘れがないかご確認ください。
        </p>
      )}

      <div className="breadcrumb-row">
        <div className="mode-tabs" role="group" aria-label="表示モード切り替え">
          <button
            type="button"
            className="mode-tab"
            aria-pressed={viewMode === 'table'}
            onClick={() => setViewMode('table')}
          >
            表プレビュー
          </button>
          <button
            type="button"
            className="mode-tab"
            aria-pressed={viewMode === 'convert'}
            onClick={() => setViewMode('convert')}
          >
            変換・書き出し
          </button>
        </div>

        {table.columnCount > 0 && (
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={handleDownloadExcelBomCsv}
          >
            Excel向け UTF-8 (BOM付) CSV保存
          </button>
        )}
      </div>

      {viewMode === 'table' ? (
        <div className="stack-sm">
          <div className="controls-row">
            <div className="field" style={{ flex: '1 1 15rem' }}>
              <label htmlFor={searchId} className="field-label">
                表内キーワード検索
              </label>
              <input
                id={searchId}
                type="search"
                className="input"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowAllRows(false);
                }}
                placeholder="全列から文字を検索…"
              />
            </div>

            {sortSpec && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSortSpec(null)}
              >
                並び替えを解除
              </button>
            )}
          </div>

          {table.columnCount === 0 ? (
            <div className="empty-state">
              <p>CSV / TSV を入力または読み込むと、ここに検索・並び替え可能な表が表示されます。</p>
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="empty-state">
              <p>検索条件「{searchQuery}」に一致する行はありませんでした。</p>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSearchQuery('')}
              >
                検索をクリア
              </button>
            </div>
          ) : (
            <>
              <div
                className="audit-table-wrap"
                style={{ maxBlockSize: '26rem', overflowY: 'auto' }}
              >
                <table className="audit-table">
                  <thead>
                    <tr>
                      <th scope="col" className="tabular-nums">
                        #
                      </th>
                      {table.headers.map((header, colIdx) => {
                        const isSorted = sortSpec?.columnIndex === colIdx;
                        const ariaSort = isSorted
                          ? sortSpec.direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none';
                        const indicator = isSorted
                          ? sortSpec.direction === 'asc'
                            ? ' ▲'
                            : ' ▼'
                          : '';
                        return (
                          <th key={`${colIdx}-${header}`} scope="col" aria-sort={ariaSort}>
                            <button
                              type="button"
                              onClick={() => handleToggleSort(colIdx)}
                              style={{
                                border: 0,
                                background: 'transparent',
                                padding: 0,
                                font: 'inherit',
                                fontWeight: 'inherit',
                                color: 'inherit',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                              }}
                              title={`${header} で並び替え`}
                            >
                              <span>{header}</span>
                              {indicator && <span aria-hidden="true">{indicator}</span>}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {displayedRows.map((row, rowIdx) => (
                      <tr key={rowIdx}>
                        <td className="tabular-nums text-muted">{rowIdx + 1}</td>
                        {table.headers.map((_, colIdx) => (
                          <td
                            key={colIdx}
                            style={{
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                              minInlineSize: '4.5rem',
                            }}
                          >
                            {row[colIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {visibleRows.length > PREVIEW_ROW_LIMIT && !showAllRows && (
                <div className="pill-row pill-row-start">
                  <span className="field-hint">
                    先頭 {PREVIEW_ROW_LIMIT.toLocaleString()} 行を表示しています（全 {visibleRows.length.toLocaleString()} 行）。
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowAllRows(true)}
                  >
                    すべて表示する
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="stack-sm">
          <div className="controls-row">
            <div className="field" style={{ flex: '1 1 14rem', maxInlineSize: '20rem' }}>
              <label htmlFor={outputFormatId} className="field-label">
                出力形式
              </label>
              <select
                id={outputFormatId}
                className="select"
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
              >
                {Object.entries(OUTPUT_FORMAT_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <label htmlFor={exportFilteredId} className="checkbox-label">
              <input
                id={exportFilteredId}
                type="checkbox"
                checked={applyFilterToExport}
                onChange={(e) => setApplyFilterToExport(e.target.checked)}
              />
              <span>検索・並び替え結果を反映</span>
            </label>
          </div>

          <div className="field">
            <label htmlFor={outputTextId} className="field-label">
              変換結果（{OUTPUT_FORMAT_LABELS[outputFormat]}）
            </label>
            <textarea
              id={outputTextId}
              className="textarea input-mono"
              style={{ minBlockSize: '13rem' }}
              readOnly
              value={convertedText}
              placeholder="変換結果がここに表示されます"
            />
          </div>

          <div className="pill-row pill-row-start">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleCopyOutput}
              disabled={!convertedText}
            >
              変換結果をコピー
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleDownloadOutput}
              disabled={!convertedText}
            >
              ファイル保存
            </button>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={handleDownloadExcelBomCsv}
              disabled={exportTable.columnCount === 0}
            >
              Excel向け UTF-8 (BOM付) CSV保存
            </button>
          </div>
        </div>
      )}

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
