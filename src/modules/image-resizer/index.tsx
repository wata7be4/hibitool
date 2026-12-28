import { useEffect, useId, useRef, useState } from 'react';
import {
  type OutputImageFormat,
  buildOutputFilename,
  calculateReductionPercent,
  calculateTargetDimensions,
  createSampleImageFile,
  fitWithinMaxSide,
  formatBytes,
  loadImageDimensions,
  resizeImageInBrowser,
} from './logic';

const MAX_SIDE_PRESETS = [1920, 1280, 800] as const;

export function ImageResizerTool() {
  const fileInputId = useId();
  const widthId = useId();
  const heightId = useId();
  const formatId = useId();
  const qualityId = useId();
  const lockId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [origSize, setOrigSize] = useState<{ width: number; height: number } | null>(null);
  const [targetWidth, setTargetWidth] = useState<number>(1280);
  const [targetHeight, setTargetHeight] = useState<number>(720);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [format, setFormat] = useState<OutputImageFormat>('image/webp');
  const [quality, setQuality] = useState<number>(0.85);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [result, setResult] = useState<{
    url: string;
    bytes: number;
    width: number;
    height: number;
    filename: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  async function handleSelectFile(file: File | null) {
    if (!file) return;
    setErrorMessage('');
    if (!file.type.startsWith('image/')) {
      setErrorMessage('画像ファイル（PNG / JPEG / WebP など）を選択してください。');
      return;
    }

    try {
      const dims = await loadImageDimensions(file);
      const nextUrl = URL.createObjectURL(file);
      setSourceFile(file);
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
      });
      const url = URL.createObjectURL(converted.blob);
      setResult({
        url,
        bytes: converted.blob.size,
        width: converted.width,
        height: converted.height,
        filename: buildOutputFilename(sourceFile.name, format),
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
        画像はブラウザ内の Canvas で処理されるため外部へ送信されません。再エンコード時に EXIF（撮影位置など）のメタデータも自動で削除されます。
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
          accept="image/*"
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
            ? `元のサイズ: ${origSize.width} × ${origSize.height} px`
            : 'PNG / JPEG / WebP などの画像ファイルに対応'}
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
            <div className="pill-row">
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
              </select>
            </div>
          </div>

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

            {format !== 'image/png' && (
              <div className="field" style={{ flex: '1 1 12rem', maxInlineSize: '20rem' }}>
                <label htmlFor={qualityId} className="field-label tabular-nums">
                  画質: {Math.round(quality * 100)}%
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

          <div className="pill-row">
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
                変換後の画像を保存（{formatBytes(result.bytes)}）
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
                  変換後: {result.width} × {result.height} px / {formatBytes(result.bytes)}{' '}
                  {reductionPercent > 0
                    ? `（${reductionPercent}% 削減）`
                    : reductionPercent < 0
                      ? `（${Math.abs(reductionPercent)}% 増加）`
                      : ''}
                </figcaption>
                <img
                  src={result.url}
                  alt="リサイズ・形式変換後の画像プレビュー"
                  className="preview-img"
                />
              </figure>
            )}
          </div>
        </>
      )}
    </div>
  );
}
