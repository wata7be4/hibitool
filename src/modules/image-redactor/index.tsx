import {
  type ClipboardEvent as ReactClipboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_BLUR_RADIUS,
  DEFAULT_BRUSH_RADIUS,
  DEFAULT_MOSAIC_BLOCK,
  type ExportImageFormat,
  type LoadedCanvasImage,
  type Point,
  type RedactionAction,
  type RedactionEffect,
  type ShapeMode,
  buildRedactedFilename,
  clampBrushRadius,
  clientToCanvasCoords,
  createSampleRedactionFile,
  exportCanvasToBlob,
  formatBytes,
  loadImagePixels,
  normalizeRect,
  renderRedactions,
  simplifyBrushPoints,
} from './logic';
import './styles.css';

const EFFECT_LABELS: Record<RedactionEffect, string> = {
  mosaic: 'モザイク',
  blur: 'ぼかし',
  black: '黒塗り',
  white: '白塗り',
};

const FORMAT_LABELS: Record<ExportImageFormat, string> = {
  'image/png': 'PNG（高画質・可逆）',
  'image/jpeg': 'JPEG（写真向け・軽量）',
  'image/webp': 'WebP（軽量・高画質）',
};

interface ActiveDrawState {
  pointerId: number;
  mode: ShapeMode;
  start: Point;
  current: Point;
  points: Point[];
}

export function ImageRedactorTool() {
  const fileInputId = useId();
  const intensityId = useId();
  const brushSizeId = useId();
  const formatId = useId();
  const qualityId = useId();
  const compareId = useId();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeDrawRef = useRef<ActiveDrawState | null>(null);

  const [sourceImage, setSourceImage] = useState<LoadedCanvasImage | null>(null);
  const [sourceName, setSourceName] = useState<string>('');
  const [sourceBytes, setSourceBytes] = useState<number>(0);

  const [effect, setEffect] = useState<RedactionEffect>('mosaic');
  const [shapeMode, setShapeMode] = useState<ShapeMode>('rect');
  const [mosaicBlock, setMosaicBlock] = useState<number>(DEFAULT_MOSAIC_BLOCK);
  const [blurRadius, setBlurRadius] = useState<number>(DEFAULT_BLUR_RADIUS);
  const [brushRadius, setBrushRadius] = useState<number>(DEFAULT_BRUSH_RADIUS);

  const [actions, setActions] = useState<RedactionAction[]>([]);
  const [redoStack, setRedoStack] = useState<RedactionAction[]>([]);
  const [compareOriginal, setCompareOriginal] = useState<boolean>(false);

  const [exportFormat, setExportFormat] = useState<ExportImageFormat>('image/png');
  const [exportQuality, setExportQuality] = useState<number>(0.9);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const activeIntensity = effect === 'blur' ? blurRadius : mosaicBlock;

  const paintDisplayFromCommitted = useCallback(
    (drawState: ActiveDrawState | null) => {
      const displayCanvas = displayCanvasRef.current;
      const committedCanvas = committedCanvasRef.current;
      if (!displayCanvas || !committedCanvas || !sourceImage) return;

      const ctx = displayCanvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, displayCanvas.width, displayCanvas.height);
      ctx.drawImage(committedCanvas, 0, 0);

      if (!drawState || compareOriginal) return;

      if (drawState.mode === 'rect') {
        const rect = normalizeRect(
          drawState.start,
          drawState.current,
          sourceImage.width,
          sourceImage.height,
        );
        if (rect.width <= 0 && rect.height <= 0) return;

        ctx.save();
        ctx.fillStyle =
          effect === 'black'
            ? 'rgba(15, 23, 42, 0.45)'
            : effect === 'white'
              ? 'rgba(255, 255, 255, 0.65)'
              : 'rgba(5, 122, 85, 0.22)';
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

        const dashScale = Math.max(1, sourceImage.width / 640);
        ctx.lineWidth = Math.max(1.5, 2 * dashScale);
        ctx.setLineDash([6 * dashScale, 4 * dashScale]);
        ctx.strokeStyle = '#ffffff';
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
        ctx.lineDashOffset = 5 * dashScale;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
      } else if (drawState.points.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = brushRadius * 2;
        ctx.strokeStyle =
          effect === 'black'
            ? 'rgba(0, 0, 0, 0.65)'
            : effect === 'white'
              ? 'rgba(255, 255, 255, 0.78)'
              : 'rgba(5, 122, 85, 0.42)';

        ctx.beginPath();
        if (drawState.points.length === 1) {
          const p = drawState.points[0];
          ctx.arc(p.x, p.y, brushRadius, 0, Math.PI * 2);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.fill();
        } else {
          ctx.moveTo(drawState.points[0].x, drawState.points[0].y);
          for (let i = 1; i < drawState.points.length; i += 1) {
            ctx.lineTo(drawState.points[i].x, drawState.points[i].y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    },
    [brushRadius, compareOriginal, effect, sourceImage],
  );

  // Re-render committed canvas whenever image, actions, or compare mode changes
  useEffect(() => {
    if (!sourceImage) return;
    const displayCanvas = displayCanvasRef.current;
    if (!displayCanvas) return;

    if (!committedCanvasRef.current) {
      committedCanvasRef.current = document.createElement('canvas');
    }
    const committedCanvas = committedCanvasRef.current;
    committedCanvas.width = sourceImage.width;
    committedCanvas.height = sourceImage.height;
    displayCanvas.width = sourceImage.width;
    displayCanvas.height = sourceImage.height;

    const committedCtx = committedCanvas.getContext('2d');
    if (!committedCtx) return;

    const targetPixels = compareOriginal
      ? sourceImage.pixels
      : renderRedactions(sourceImage.pixels, sourceImage.width, sourceImage.height, actions);

    const imgData = committedCtx.createImageData(sourceImage.width, sourceImage.height);
    imgData.data.set(targetPixels);
    committedCtx.putImageData(imgData, 0, 0);

    paintDisplayFromCommitted(activeDrawRef.current);
  }, [actions, compareOriginal, paintDisplayFromCommitted, sourceImage]);

  const handleLoadBlob = useCallback(async (file: Blob, labelName: string) => {
    setErrorMessage('');
    try {
      const loaded = await loadImagePixels(file);
      activeDrawRef.current = null;
      setSourceImage(loaded);
      setSourceName(labelName);
      setSourceBytes(file.size);
      setActions([]);
      setRedoStack([]);
      setCompareOriginal(false);
      setStatusMessage(
        loaded.downscaled
          ? `${labelName} を読み込みました（端末メモリ保護のため ${loaded.originalWidth}×${loaded.originalHeight} から ${loaded.width}×${loaded.height} px に自動調整）。`
          : `${labelName}（${loaded.width}×${loaded.height} px）を読み込みました。隠したい箇所をドラッグまたはなぞってください。`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '画像の読み込みに失敗しました。',
      );
    }
  }, []);

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      setErrorMessage('PNG / JPEG / WebP などの画像ファイルを選択してください。');
      return;
    }
    await handleLoadBlob(file, file.name);
  }

  async function handleLoadSample() {
    setErrorMessage('');
    try {
      const sample = await createSampleRedactionFile();
      await handleLoadBlob(sample, sample.name);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'サンプル画像の生成に失敗しました。',
      );
    }
  }

  async function handleReadClipboardButton() {
    setErrorMessage('');
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      setErrorMessage(
        'このブラウザではボタンからの貼り付けに対応していません。画面上で Ctrl+V（Mac は Cmd+V）をお試しください。',
      );
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          await handleLoadBlob(blob, 'clipboard-image.png');
          return;
        }
      }
      setErrorMessage('クリップボード内に画像が見つかりませんでした。');
    } catch {
      setErrorMessage(
        'クリップボードの読み取りが許可されませんでした。ページ上で Ctrl+V / Cmd+V で貼り付けるか、ファイルを選択してください。',
      );
    }
  }

  function handleContainerPaste(e: ReactClipboardEvent<HTMLDivElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleLoadBlob(file, file.name || 'pasted-image.png');
          return;
        }
      }
    }
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!sourceImage || compareOriginal) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const canvas = displayCanvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const point = clientToCanvasCoords(
      e.clientX,
      e.clientY,
      rect,
      sourceImage.width,
      sourceImage.height,
    );

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable for this pointer event
    }
    const drawState: ActiveDrawState = {
      pointerId: e.pointerId,
      mode: shapeMode,
      start: point,
      current: point,
      points: [point],
    };
    activeDrawRef.current = drawState;
    paintDisplayFromCommitted(drawState);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const drawState = activeDrawRef.current;
    if (!drawState || drawState.pointerId !== e.pointerId || !sourceImage) return;

    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const point = clientToCanvasCoords(
      e.clientX,
      e.clientY,
      canvas.getBoundingClientRect(),
      sourceImage.width,
      sourceImage.height,
    );

    drawState.current = point;
    if (drawState.mode === 'brush') {
      const last = drawState.points[drawState.points.length - 1];
      const dx = point.x - last.x;
      const dy = point.y - last.y;
      if (dx * dx + dy * dy >= 4) {
        drawState.points.push(point);
      }
    }
    paintDisplayFromCommitted(drawState);
  }

  function finishPointerDraw(e: ReactPointerEvent<HTMLCanvasElement>, cancelled: boolean) {
    const drawState = activeDrawRef.current;
    if (!drawState || drawState.pointerId !== e.pointerId || !sourceImage) return;

    const canvas = displayCanvasRef.current;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture was not active
      }
    }

    activeDrawRef.current = null;

    if (cancelled) {
      paintDisplayFromCommitted(null);
      return;
    }

    if (drawState.mode === 'rect') {
      const box = normalizeRect(
        drawState.start,
        drawState.current,
        sourceImage.width,
        sourceImage.height,
      );
      if (box.width < 3 || box.height < 3) {
        paintDisplayFromCommitted(null);
        return;
      }
      const nextAction: RedactionAction = {
        kind: 'rect',
        effect,
        intensity: activeIntensity,
        ...box,
      };
      setActions((prev) => [...prev, nextAction]);
      setRedoStack([]);
      setStatusMessage(
        `${EFFECT_LABELS[effect]}（${box.width}×${box.height} px）を適用しました。`,
      );
    } else {
      const simplified = simplifyBrushPoints(drawState.points, Math.max(2, brushRadius * 0.2));
      if (simplified.length === 0) {
        paintDisplayFromCommitted(null);
        return;
      }
      const nextAction: RedactionAction = {
        kind: 'brush',
        effect,
        intensity: activeIntensity,
        radius: clampBrushRadius(brushRadius),
        points: simplified,
      };
      setActions((prev) => [...prev, nextAction]);
      setRedoStack([]);
      setStatusMessage(`${EFFECT_LABELS[effect]}（ブラシ）を適用しました。`);
    }
  }

  function handleUndo() {
    if (actions.length === 0) return;
    const last = actions[actions.length - 1];
    setActions((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, last]);
    setStatusMessage('直前の加工を 1 つ元に戻しました。');
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setActions((prev) => [...prev, next]);
    setStatusMessage('取り消した加工をやり直しました。');
  }

  function handleResetRedactions() {
    if (actions.length === 0) return;
    setActions([]);
    setRedoStack([]);
    setStatusMessage('加工をすべて解除し、元の画像に戻しました。');
  }

  async function handleDownload() {
    if (!sourceImage) return;
    setErrorMessage('');
    setIsExporting(true);
    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = sourceImage.width;
      exportCanvas.height = sourceImage.height;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('書き出し用 Canvas を初期化できませんでした。');
      }
      const finalPixels = renderRedactions(
        sourceImage.pixels,
        sourceImage.width,
        sourceImage.height,
        actions,
      );
      const imgData = ctx.createImageData(sourceImage.width, sourceImage.height);
      imgData.data.set(finalPixels);
      ctx.putImageData(imgData, 0, 0);

      const blob = await exportCanvasToBlob(exportCanvas, exportFormat, exportQuality);
      const filename = buildRedactedFilename(sourceName || 'image.png', exportFormat);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMessage(
        `${filename}（${formatBytes(blob.size)} / EXIF削除済み）を保存しました。`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '画像の保存に失敗しました。',
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleCopyImage() {
    if (!sourceImage) return;
    setErrorMessage('');
    if (
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== 'function' ||
      typeof ClipboardItem === 'undefined'
    ) {
      setErrorMessage(
        'このブラウザは画像のクリップボードコピーに対応していません。「画像を保存」をご利用ください。',
      );
      return;
    }
    setIsExporting(true);
    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = sourceImage.width;
      exportCanvas.height = sourceImage.height;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('書き出し用 Canvas を初期化できませんでした。');
      }
      const finalPixels = renderRedactions(
        sourceImage.pixels,
        sourceImage.width,
        sourceImage.height,
        actions,
      );
      const imgData = ctx.createImageData(sourceImage.width, sourceImage.height);
      imgData.data.set(finalPixels);
      ctx.putImageData(imgData, 0, 0);

      const pngBlob = await exportCanvasToBlob(exportCanvas, 'image/png', 1);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setStatusMessage('加工後の画像（EXIFなし PNG）をクリップボードにコピーしました。');
    } catch {
      setErrorMessage(
        'クリップボードへのコピーに失敗しました。「画像を保存」ボタンから保存してください。',
      );
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="stack-md" onPaste={handleContainerPaste}>
      <p className="callout callout-safe">
        読み込んだ画像やスクリーンショットはブラウザ内のメモリだけで加工され、外部サーバーへ送信されることはありません。保存時には位置情報・撮影機種などの EXIF メタデータも自動で削除されます。
      </p>

      <div
        className={`dropzone${isDraggingFile ? ' is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          const dropped = e.dataTransfer.files?.[0] ?? null;
          void handleFileSelect(dropped);
        }}
      >
        <input
          ref={fileInputRef}
          id={fileInputId}
          type="file"
          accept="image/*"
          className="visually-hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0] ?? null;
            void handleFileSelect(chosen);
          }}
        />
        <p className="field-label">
          {sourceImage
            ? `編集中: ${sourceName}（${sourceImage.width} × ${sourceImage.height} px / 元サイズ ${formatBytes(sourceBytes)}）`
            : '画像をドロップ、選択、または Ctrl+V でスクリーンショットを貼り付け'}
        </p>
        <div className="pill-row">
          <label htmlFor={fileInputId} className="btn btn-primary btn-sm">
            画像を選ぶ
          </label>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void handleReadClipboardButton()}
          >
            クリップボードから貼付
          </button>
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={() => void handleLoadSample()}
          >
            サンプル画像で試す
          </button>
        </div>
      </div>

      {errorMessage && (
        <p className="callout callout-danger" role="alert">
          {errorMessage}
        </p>
      )}

      {sourceImage ? (
        <>
          <div className="redactor-toolbar-card">
            <div className="redactor-mode-row">
              <div className="redactor-tabs-wrap">
                <span className="field-label">加工の種類:</span>
                <div className="mode-tabs" role="group" aria-label="加工の種類">
                  {(['mosaic', 'blur', 'black', 'white'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className="mode-tab"
                      aria-pressed={effect === mode}
                      onClick={() => setEffect(mode)}
                    >
                      {EFFECT_LABELS[mode]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="redactor-tabs-wrap">
                <span className="field-label">塗り方:</span>
                <div className="mode-tabs" role="group" aria-label="塗り方">
                  <button
                    type="button"
                    className="mode-tab"
                    aria-pressed={shapeMode === 'rect'}
                    onClick={() => setShapeMode('rect')}
                  >
                    四角で囲む
                  </button>
                  <button
                    type="button"
                    className="mode-tab"
                    aria-pressed={shapeMode === 'brush'}
                    onClick={() => setShapeMode('brush')}
                  >
                    なぞる (ブラシ)
                  </button>
                </div>
              </div>
            </div>

            <div className="redactor-sliders-grid">
              {(effect === 'mosaic' || effect === 'blur') && (
                <div className="field">
                  <label htmlFor={intensityId} className="field-label">
                    {effect === 'mosaic' ? 'モザイクの粗さ' : 'ぼかしの強さ'}
                  </label>
                  <div className="redactor-range-row">
                    <input
                      id={intensityId}
                      type="range"
                      className="redactor-range"
                      min={effect === 'mosaic' ? 6 : 4}
                      max={effect === 'mosaic' ? 60 : 36}
                      step={1}
                      value={activeIntensity}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        if (effect === 'mosaic') setMosaicBlock(val);
                        else setBlurRadius(val);
                      }}
                    />
                    <span className="redactor-range-value">{activeIntensity} px</span>
                  </div>
                </div>
              )}

              {shapeMode === 'brush' && (
                <div className="field">
                  <label htmlFor={brushSizeId} className="field-label">
                    ブラシの太さ（半径）
                  </label>
                  <div className="redactor-range-row">
                    <input
                      id={brushSizeId}
                      type="range"
                      className="redactor-range"
                      min={6}
                      max={96}
                      step={2}
                      value={brushRadius}
                      onChange={(e) =>
                        setBrushRadius(Number.parseInt(e.target.value, 10))
                      }
                    />
                    <span className="redactor-range-value">{brushRadius} px</span>
                  </div>
                </div>
              )}
            </div>

            <div className="breadcrumb-row">
              <div className="pill-row pill-row-start">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleUndo}
                  disabled={actions.length === 0}
                >
                  1つ戻す
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                >
                  やり直す
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleResetRedactions}
                  disabled={actions.length === 0}
                >
                  加工を全解除
                </button>
              </div>

              <label htmlFor={compareId} className="checkbox-label">
                <input
                  id={compareId}
                  type="checkbox"
                  checked={compareOriginal}
                  onChange={(e) => setCompareOriginal(e.target.checked)}
                />
                <span>加工前の元画像を表示して比較</span>
              </label>
            </div>
          </div>

          <div className="redactor-stage">
            <canvas
              ref={displayCanvasRef}
              className={`redactor-canvas${compareOriginal ? ' is-comparing' : ''}`}
              aria-label="加工キャンバス：隠したい場所をドラッグまたはなぞって指定"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => finishPointerDraw(e, false)}
              onPointerCancel={(e) => finishPointerDraw(e, true)}
            />
            <p className="redactor-stage-hint">
              {compareOriginal
                ? '比較表示中です（チェックを外すと編集に戻ります）'
                : shapeMode === 'rect'
                  ? `画像の上をドラッグして四角で囲むと「${EFFECT_LABELS[effect]}」がかかります`
                  : `画像の上を指やマウスでなぞると「${EFFECT_LABELS[effect]}」がかかります`}
            </p>
          </div>

          <div className="stats-grid" aria-label="加工状況サマリー">
            <div className="stat-tile stat-primary">
              <span className="stat-label">加工箇所</span>
              <span className="stat-value">{actions.length} 件</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">画像サイズ</span>
              <span className="stat-value" style={{ fontSize: '1.15rem' }}>
                {sourceImage.width} × {sourceImage.height}
              </span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">EXIF メタデータ</span>
              <span className="stat-value" style={{ fontSize: '1.15rem' }}>
                保存時に自動削除
              </span>
            </div>
          </div>

          <div className="controls-grid">
            <div className="field">
              <label htmlFor={formatId} className="field-label">
                保存形式
              </label>
              <select
                id={formatId}
                className="select"
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as ExportImageFormat)}
              >
                {Object.entries(FORMAT_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {exportFormat !== 'image/png' && (
              <div className="field">
                <label htmlFor={qualityId} className="field-label">
                  画質（{Math.round(exportQuality * 100)}%）
                </label>
                <div className="redactor-range-row" style={{ minBlockSize: '2.65rem' }}>
                  <input
                    id={qualityId}
                    type="range"
                    className="redactor-range"
                    min={0.3}
                    max={1}
                    step={0.05}
                    value={exportQuality}
                    onChange={(e) => setExportQuality(Number.parseFloat(e.target.value))}
                  />
                  <span className="redactor-range-value">
                    {Math.round(exportQuality * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="pill-row pill-row-start">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleDownload()}
              disabled={isExporting}
            >
              {isExporting ? '書き出し中…' : '加工済み画像を保存（EXIF削除）'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void handleCopyImage()}
              disabled={isExporting}
            >
              クリップボードにコピー
            </button>
          </div>

          <p className="field-hint">
            ※ 強固な秘匿（公開資料の住所や番号など）には復元不可能な「黒塗り」「白塗り」の使用をおすすめします。
          </p>
        </>
      ) : (
        <div className="empty-state">
          <p>
            上のボタンから画像を選ぶか、「サンプル画像で試す」を押すと加工キャンバスが開きます。
          </p>
        </div>
      )}

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
