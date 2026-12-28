import { useEffect, useId, useRef, useState } from 'react';
import {
  type OutputImageFormat,
  type PdfPagePreset,
  buildOutputFilename,
  calculateReductionPercent,
  calculateTargetDimensions,
  createSampleImageFile,
  detectCanvasFormatSupport,
  detectImageFormatInfo,
  fitWithinMaxSide,
  formatBytes,
  isLossyQualityFormat,
  loadImageDimensions,
  readFileHeaderBytes,
  resizeImageInBrowser,
} from './logic';

const MAX_SIDE_PRESETS = [1920, 1280, 800] as const;

export function ImageResizerTool() {
  const fileInputId = useId();
  const widthId = useId();
  const heightId = useId();
  const formatId = useId();
  const pdfPresetId = useId();
  const qualityId = useId();
  const lockId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceKindLabel, setSourceKindLabel] = useState<string>('');
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [origSize, setOrigSize] = useState<{ width: number; height: number } | null>(null);
  const [targetWidth, setTargetWidth] = useState<number>(1280);
  const [targetHeight, setTargetHeight] = useState<number>(720);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [format, setFormat] = useState<OutputImageFormat>('image/webp');
  const [pdfPagePreset, setPdfPagePreset] = useState<PdfPagePreset>('a4-auto');
  const [quality, setQuality] = useState<number>(0.85);
  const [avifSupported, setAvifSupported] = useState<boolean | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [result, setResult] = useState<{
    url: string;
    previewUrl: string;
    format: OutputImageFormat;
    bytes: number;
    width: number;
    height: number;
    filename: string;
    metaNote?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void detectCanvasFormatSupport('image/avif').then((supported) => {
      if (active) setAvifSupported(supported);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
      if (result?.previewUrl && result.previewUrl !== result.url) {
        URL.revokeObjectURL(result.previewUrl);
      }
    };
  }, [result]);

  async function handleSelectFile(file: File | null) {
    if (!file) return;
    setErrorMessage('');
    const headerBytes = await readFileHeaderBytes(file);
    const formatInfo = detectImageFormatInfo(file, headerBytes);
    if (!formatInfo.supportedCandidate) {
      setErrorMessage(
        '画像ファイル（PNG / JPEG / WebP / AVIF / BMP / GIF / SVG / ICO / HEIC など）を選択してください。',
      );
      return;
    }

    try {
      const dims = await loadImageDimensions(file);
      const nextUrl = URL.createObjectURL(file);
      setSourceFile(file);
      setSourceKindLabel(formatInfo.kindLabel);
      setSourceUrl(nextUrl);
      setOrigSize(dims);
      setTargetWidth(dims.width);
      setTargetHeight(dims.height);
      setResult(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '画像の読み込みに失敗しました。',
      );
    }
  }

  async function handleTrySampleImage() {
    setErrorMessage('');
    try {
      const sampleFile = await createSampleImageFile();
      await handleSelectFile(sampleFile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'サンプル画像の生成に失敗しました。',
      );
    }
  }

  function handleDimensionChange(axis: 'width' | 'height', rawValue: string) {
    const parsed = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    if (!origSize) {
      if (axis === 'width') setTargetWidth(parsed);
      else setTargetHeight(parsed);
      return;
    }

    const next = calculateTargetDimensions({
      origWidth: origSize.width,
      origHeight: origSize.height,
      targetWidth: axis === 'width' ? parsed : targetWidth,
      targetHeight: axis === 'height' ? parsed : targetHeight,
      lockAspect,
      changedAxis: axis,
    });
    setTargetWidth(next.width);
    setTargetHeight(next.height);
  }

  function handleApplyPreset(maxSide: number | 'original') {
    if (!origSize) return;
    if (maxSide === 'original') {
      setTargetWidth(origSize.width);
      setTargetHeight(origSize.height);
      return;
    }
    const fitted = fitWithinMaxSide(origSize.width, origSize.height, maxSide);
    setTargetWidth(fitted.width);
    setTargetHeight(fitted.height);
  }

  async function handleConvert() {
    if (!sourceFile) return;
    setErrorMessage('');
    setIsProcessing(true);
    try {
      const converted = await resizeImageInBrowser(sourceFile, {
        width: targetWidth,
        height: targetHeight,
        format,
        quality,
        pdfPagePreset,
      });
      const url = URL.createObjectURL(converted.blob);
      const previewUrl = converted.previewBlob
        ? URL.createObjectURL(converted.previewBlob)
        : url;
      setResult({
        url,
        previewUrl,
        format,
        bytes: converted.blob.size,
        width: converted.width,
        height: converted.height,
        filename: buildOutputFilename(sourceFile.name, format),
        metaNote: converted.metaNote,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '画像の変換に失敗しました。',
      );
    } finally {
      setIsProcessing(false);
    }
  }

  const reductionPercent =
    sourceFile && result ? calculateReductionPercent(sourceFile.size, result.bytes) : 0;

  return (
    <div className="stack-md">
      <p className="callout callout-safe">
        画像はブラウザ内メモリだけで処理されるため外部へ送信されません。PDF・WebP・JPEG・PNG・AVIF・BMP・ICO への変換と、EXIF（撮影位置など）の自動削除に対応しています。
      </p>

      <div
        className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = e.dataTransfer.files?.[0] ?? null;
          void handleSelectFile(dropped);
        }}
      >
        <input
          ref={inputRef}
          id={fileInputId}
          type="file"
          accept="image/*,.heic,.heif,.avif,.bmp,.gif,.svg,.ico,.tif,.tiff"
          className="visually-hidden"
          aria-label="画像ファイルを選択"
          onChange={(e) => {
            const chosen = e.target.files?.[0] ?? null;
            void handleSelectFile(chosen);
          }}
        />
        <p className="field-label">
          {sourceFile
            ? `選択中: ${sourceFile.name}（${formatBytes(sourceFile.size)}）`
            : 'ここに画像をドラッグ＆ドロップ'}
        </p>
        <p className="field-hint">
          {origSize
            ? `形式: ${sourceKindLabel} / 元のサイズ: ${origSize.width} × ${origSize.height} px`
            : 'PNG / JPEG / WebP / AVIF / BMP / GIF / SVG / ICO（Safari では iPhone の HEIC/HEIF も対応）'}
        </p>
        <div className="pill-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => inputRef.current?.click()}
          >
            ファイルを選択
          </button>
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={() => void handleTrySampleImage()}
          >
            サンプル画像を生成して試す
          </button>
        </div>
      </div>

      {errorMessage && (
        <p className="callout callout-danger" role="alert">
          {errorMessage}
        </p>
      )}

      {sourceFile && origSize && (
        <>
          <div className="stack-sm">
            <span className="field-label">長辺プリセット</span>
            <div className="pill-row pill-row-start">
              {MAX_SIDE_PRESETS.map((size) => (
                <button
                  key={size}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleApplyPreset(size)}
                >
                  長辺 {size}px
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => handleApplyPreset('original')}
              >
                元のサイズに戻す
              </button>
            </div>
          </div>

          <div className="controls-grid">
            <div className="field">
              <label htmlFor={widthId} className="field-label">
                幅 (px)
              </label>
              <input
                id={widthId}
                type="number"
                min={1}
                max={8192}
                className="input tabular-nums"
                value={targetWidth}
                onChange={(e) => handleDimensionChange('width', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor={heightId} className="field-label">
                高さ (px)
              </label>
              <input
                id={heightId}
                type="number"
                min={1}
                max={8192}
                className="input tabular-nums"
                value={targetHeight}
                onChange={(e) => handleDimensionChange('height', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor={formatId} className="field-label">
                出力形式
              </label>
              <select
                id={formatId}
                className="select"
                value={format}
                onChange={(e) => setFormat(e.target.value as OutputImageFormat)}
              >
                <option value="image/webp">WebP（軽量・おすすめ）</option>
                <option value="image/jpeg">JPEG（写真向け）</option>
                <option value="image/png">PNG（劣化なし）</option>
                <option value="application/pdf">PDF（書類・印刷・共有向け）</option>
                <option value="image/avif">
                  {avifSupported === false
                    ? 'AVIF（このブラウザ非対応）'
                    : 'AVIF（次世代高圧縮）'}
                </option>
                <option value="image/bmp">BMP（無圧縮ビットマップ）</option>
                <option value="image/x-icon">ICO（ファビコン・アイコン）</option>
              </select>
            </div>

            {format === 'application/pdf' && (
              <div className="field">
                <label htmlFor={pdfPresetId} className="field-label">
                  PDF ページサイズ
                </label>
                <select
                  id={pdfPresetId}
                  className="select"
                  value={pdfPagePreset}
                  onChange={(e) => setPdfPagePreset(e.target.value as PdfPagePreset)}
                >
                  <option value="a4-auto">A4（縦横自動・余白あり）</option>
                  <option value="a4-portrait">A4 縦（余白あり）</option>
                  <option value="a4-landscape">A4 横（余白あり）</option>
                  <option value="fit">画像サイズに合わせる</option>
                </select>
              </div>
            )}
          </div>

          {format === 'image/avif' && avifSupported === false && (
            <p className="callout callout-warn" role="status">
              お使いのブラウザは Canvas からの AVIF 書き出しに未対応です。WebP または JPEG をお選びください。
            </p>
          )}

          {format === 'image/x-icon' && (
            <p className="field-hint">
              ICO 形式の仕様上、256px を超える画像は最大 256 × 256 px に自動縮小して書き出します。
            </p>
          )}

          <div className="controls-row">
            <label htmlFor={lockId} className="checkbox-label">
              <input
                id={lockId}
                type="checkbox"
                checked={lockAspect}
                onChange={(e) => setLockAspect(e.target.checked)}
              />
              <span>縦横比を維持する</span>
            </label>

            {isLossyQualityFormat(format) && (
              <div className="field" style={{ flex: '1 1 12rem', maxInlineSize: '20rem' }}>
                <label htmlFor={qualityId} className="field-label tabular-nums">
                  {format === 'application/pdf' ? 'PDF 内蔵画像の画質' : '画質'}:{' '}
                  {Math.round(quality * 100)}%
                </label>
                <input
                  id={qualityId}
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </div>
            )}
          </div>

          <div className="pill-row pill-row-start">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleConvert}
              disabled={isProcessing}
            >
              {isProcessing ? '変換中…' : 'リサイズ・変換を実行'}
            </button>

            {result && (
              <a
                href={result.url}
                download={result.filename}
                className="btn"
              >
                {result.format === 'application/pdf'
                  ? `PDF を保存（${formatBytes(result.bytes)}）`
                  : `変換後の画像を保存（${formatBytes(result.bytes)}）`}
              </a>
            )}
          </div>

          <div className="preview-grid">
            <figure className="preview-box">
              <figcaption className="field-label tabular-nums">
                元画像: {origSize.width} × {origSize.height} px / {formatBytes(sourceFile.size)}
              </figcaption>
              <img
                src={sourceUrl}
                alt="変換前の元画像プレビュー"
                className="preview-img"
              />
            </figure>

            {result && (
              <figure className="preview-box">
                <figcaption className="field-label tabular-nums">
                  {result.format === 'application/pdf' ? '変換後 PDF: ' : '変換後: '}
                  {result.width} × {result.height} px / {formatBytes(result.bytes)}
                  {result.metaNote ? `（${result.metaNote}）` : ''}
                  {result.format !== 'application/pdf' && reductionPercent > 0
                    ? `（${reductionPercent}% 削減）`
                    : result.format !== 'application/pdf' && reductionPercent < 0
                      ? `（${Math.abs(reductionPercent)}% 増加）`
                      : ''}
                </figcaption>
                <img
                  src={result.previewUrl}
                  alt={
                    result.format === 'application/pdf'
                      ? '変換後 PDF のページ内容プレビュー'
                      : 'リサイズ・形式変換後の画像プレビュー'
                  }
                  className="preview-img"
                />
              </figure>
            )}
          </div>
        </>
      )}

      <details className="disclosure">
        <summary>対応している入力・出力形式と iPhone（HEIC）について</summary>
        <div className="disclosure-body">
          <ul className="rule-list">
            <li>
              <strong>出力形式（7種）</strong>：WebP / JPEG / PNG / PDF（1ページ・A4または画像サイズ）/ AVIF（対応ブラウザ）/ BMP / ICO（最大 256px）をすべて端末内で生成します。
            </li>
            <li>
              <strong>iPhone 独自形式（HEIC / HEIF）</strong>：ブラウザ標準のデコーダを利用するため、Apple 端末の Safari ではそのまま読み込んで PDF や JPEG 等へ変換できます。Chrome 等の非対応ブラウザでは iPhone の共有設定で「互換性のある形式（JPEG）」をお使いください。
            </li>
            <li>
              <strong>メタデータ削除</strong>：Canvas への再描画と新規エンコードにより、撮影場所や端末名などの EXIF 情報は出力ファイルに引き継がれません。
            </li>
          </ul>
        </div>
      </details>
    </div>
  );
}
