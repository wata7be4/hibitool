export type RedactionEffect = 'mosaic' | 'blur' | 'black' | 'white';
export type ShapeMode = 'rect' | 'brush';
export type ExportImageFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface Point {
  x: number;
  y: number;
}

export interface PixelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RectRedactionAction {
  kind: 'rect';
  effect: RedactionEffect;
  intensity: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BrushRedactionAction {
  kind: 'brush';
  effect: RedactionEffect;
  intensity: number;
  radius: number;
  points: Point[];
}

export type RedactionAction = RectRedactionAction | BrushRedactionAction;

export const DEFAULT_MOSAIC_BLOCK = 18;
export const DEFAULT_BLUR_RADIUS = 14;
export const DEFAULT_BRUSH_RADIUS = 24;
export const MAX_WORKING_AREA = 12_000_000;
export const MAX_WORKING_SIDE = 3200;

export function clampIntensity(effect: RedactionEffect, value: number): number {
  if (!Number.isFinite(value)) {
    return effect === 'blur' ? DEFAULT_BLUR_RADIUS : DEFAULT_MOSAIC_BLOCK;
  }
  if (effect === 'blur') {
    return Math.min(40, Math.max(2, Math.round(value)));
  }
  return Math.min(64, Math.max(4, Math.round(value)));
}

export function clampBrushRadius(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BRUSH_RADIUS;
  return Math.min(120, Math.max(4, Math.round(value)));
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 0.9;
  return Math.min(1, Math.max(0.1, Number(quality.toFixed(2))));
}

export function normalizeRect(
  start: Point,
  end: Point,
  boundsWidth: number,
  boundsHeight: number,
): PixelBox {
  const safeW = Math.max(0, Math.round(boundsWidth));
  const safeH = Math.max(0, Math.round(boundsHeight));
  const x1 = Math.max(0, Math.min(safeW, Math.round(Math.min(start.x, end.x))));
  const y1 = Math.max(0, Math.min(safeH, Math.round(Math.min(start.y, end.y))));
  const x2 = Math.max(0, Math.min(safeW, Math.round(Math.max(start.x, end.x))));
  const y2 = Math.max(0, Math.min(safeH, Math.round(Math.max(start.y, end.y))));
  return {
    x: x1,
    y: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
  };
}

export function clientToCanvasCoords(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  canvasWidth: number,
  canvasHeight: number,
): Point {
  if (rect.width <= 0 || rect.height <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return { x: 0, y: 0 };
  }
  const rawX = ((clientX - rect.left) / rect.width) * canvasWidth;
  const rawY = ((clientY - rect.top) / rect.height) * canvasHeight;
  return {
    x: Math.max(0, Math.min(canvasWidth, rawX)),
    y: Math.max(0, Math.min(canvasHeight, rawY)),
  };
}

export function simplifyBrushPoints(points: readonly Point[], minSpacing = 3): Point[] {
  if (points.length <= 1) return points.map((p) => ({ x: p.x, y: p.y }));
  const result: Point[] = [{ x: points[0].x, y: points[0].y }];
  const minDistSq = minSpacing * minSpacing;
  for (let i = 1; i < points.length; i += 1) {
    const prev = result[result.length - 1];
    const curr = points[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (dx * dx + dy * dy >= minDistSq || i === points.length - 1) {
      result.push({ x: curr.x, y: curr.y });
    }
  }
  return result;
}

export function buildBrushBoundingBox(
  points: readonly Point[],
  radius: number,
  boundsWidth: number,
  boundsHeight: number,
): PixelBox {
  if (points.length === 0 || boundsWidth <= 0 || boundsHeight <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const r = Math.max(1, Math.ceil(radius));
  let minX = points[0].x;
  let maxX = points[0].x;
  let minY = points[0].y;
  let maxY = points[0].y;
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const x1 = Math.max(0, Math.floor(minX - r));
  const y1 = Math.max(0, Math.floor(minY - r));
  const x2 = Math.min(Math.round(boundsWidth), Math.ceil(maxX + r));
  const y2 = Math.min(Math.round(boundsHeight), Math.ceil(maxY + r));
  return {
    x: x1,
    y: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
  };
}

function distanceSquaredToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const distX = px - projX;
  const distY = py - projY;
  return distX * distX + distY * distY;
}

export function isPointNearBrushStroke(
  px: number,
  py: number,
  points: readonly Point[],
  radius: number,
): boolean {
  if (points.length === 0) return false;
  const rSq = radius * radius;
  if (points.length === 1) {
    const dx = px - points[0].x;
    const dy = py - points[0].y;
    return dx * dx + dy * dy <= rSq;
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (distanceSquaredToSegment(px, py, a.x, a.y, b.x, b.y) <= rSq) {
      return true;
    }
  }
  return false;
}

export function applyMosaicRegion(
  data: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  box: PixelBox,
  blockSize: number,
  predicate?: (px: number, py: number) => boolean,
): void {
  if (box.width <= 0 || box.height <= 0 || imgWidth <= 0 || imgHeight <= 0) return;
  const block = Math.max(2, Math.round(blockSize));
  const xEnd = Math.min(imgWidth, box.x + box.width);
  const yEnd = Math.min(imgHeight, box.y + box.height);
  const startTileX = Math.floor(Math.max(0, box.x) / block) * block;
  const startTileY = Math.floor(Math.max(0, box.y) / block) * block;

  for (let ty = startTileY; ty < yEnd; ty += block) {
    const tileYEnd = Math.min(imgHeight, ty + block);
    for (let tx = startTileX; tx < xEnd; tx += block) {
      const tileXEnd = Math.min(imgWidth, tx + block);
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let count = 0;

      for (let py = ty; py < tileYEnd; py += 1) {
        const rowOffset = py * imgWidth;
        for (let px = tx; px < tileXEnd; px += 1) {
          const idx = (rowOffset + px) * 4;
          sumR += data[idx];
          sumG += data[idx + 1];
          sumB += data[idx + 2];
          sumA += data[idx + 3];
          count += 1;
        }
      }

      if (count === 0) continue;
      const avgR = Math.round(sumR / count);
      const avgG = Math.round(sumG / count);
      const avgB = Math.round(sumB / count);
      const avgA = Math.round(sumA / count);

      const writeYStart = Math.max(box.y, ty);
      const writeYEnd = Math.min(yEnd, tileYEnd);
      const writeXStart = Math.max(box.x, tx);
      const writeXEnd = Math.min(xEnd, tileXEnd);

      for (let py = writeYStart; py < writeYEnd; py += 1) {
        const rowOffset = py * imgWidth;
        for (let px = writeXStart; px < writeXEnd; px += 1) {
          if (predicate && !predicate(px + 0.5, py + 0.5)) continue;
          const idx = (rowOffset + px) * 4;
          data[idx] = avgR;
          data[idx + 1] = avgG;
          data[idx + 2] = avgB;
          data[idx + 3] = avgA;
        }
      }
    }
  }
}

function boxBlurHorizontal(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number,
): void {
  const winSize = radius * 2 + 1;
  for (let y = 0; y < h; y += 1) {
    const rowBase = y * w * 4;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumA = 0;

    for (let k = -radius; k <= radius; k += 1) {
      const sx = Math.max(0, Math.min(w - 1, k));
      const idx = rowBase + sx * 4;
      sumR += src[idx];
      sumG += src[idx + 1];
      sumB += src[idx + 2];
      sumA += src[idx + 3];
    }

    for (let x = 0; x < w; x += 1) {
      const outIdx = rowBase + x * 4;
      dst[outIdx] = Math.round(sumR / winSize);
      dst[outIdx + 1] = Math.round(sumG / winSize);
      dst[outIdx + 2] = Math.round(sumB / winSize);
      dst[outIdx + 3] = Math.round(sumA / winSize);

      const leaveX = Math.max(0, Math.min(w - 1, x - radius));
      const enterX = Math.max(0, Math.min(w - 1, x + radius + 1));
      const leaveIdx = rowBase + leaveX * 4;
      const enterIdx = rowBase + enterX * 4;

      sumR += src[enterIdx] - src[leaveIdx];
      sumG += src[enterIdx + 1] - src[leaveIdx + 1];
      sumB += src[enterIdx + 2] - src[leaveIdx + 2];
      sumA += src[enterIdx + 3] - src[leaveIdx + 3];
    }
  }
}

function boxBlurVertical(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number,
): void {
  const winSize = radius * 2 + 1;
  const stride = w * 4;
  for (let x = 0; x < w; x += 1) {
    const colBase = x * 4;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumA = 0;

    for (let k = -radius; k <= radius; k += 1) {
      const sy = Math.max(0, Math.min(h - 1, k));
      const idx = sy * stride + colBase;
      sumR += src[idx];
      sumG += src[idx + 1];
      sumB += src[idx + 2];
      sumA += src[idx + 3];
    }

    for (let y = 0; y < h; y += 1) {
      const outIdx = y * stride + colBase;
      dst[outIdx] = Math.round(sumR / winSize);
      dst[outIdx + 1] = Math.round(sumG / winSize);
      dst[outIdx + 2] = Math.round(sumB / winSize);
      dst[outIdx + 3] = Math.round(sumA / winSize);

      const leaveY = Math.max(0, Math.min(h - 1, y - radius));
      const enterY = Math.max(0, Math.min(h - 1, y + radius + 1));
      const leaveIdx = leaveY * stride + colBase;
      const enterIdx = enterY * stride + colBase;

      sumR += src[enterIdx] - src[leaveIdx];
      sumG += src[enterIdx + 1] - src[leaveIdx + 1];
      sumB += src[enterIdx + 2] - src[leaveIdx + 2];
      sumA += src[enterIdx + 3] - src[leaveIdx + 3];
    }
  }
}

export function applyBlurRegion(
  data: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  box: PixelBox,
  radius: number,
  predicate?: (px: number, py: number) => boolean,
): void {
  if (box.width <= 0 || box.height <= 0 || imgWidth <= 0 || imgHeight <= 0) return;
  const r = clampIntensity('blur', radius);
  const pad = Math.min(r * 2, 48);

  const px0 = Math.max(0, box.x - pad);
  const py0 = Math.max(0, box.y - pad);
  const px1 = Math.min(imgWidth, box.x + box.width + pad);
  const py1 = Math.min(imgHeight, box.y + box.height + pad);
  const pw = px1 - px0;
  const ph = py1 - py0;
  if (pw <= 0 || ph <= 0) return;

  const bufA = new Uint8ClampedArray(pw * ph * 4);
  const bufB = new Uint8ClampedArray(pw * ph * 4);

  for (let y = 0; y < ph; y += 1) {
    const srcOffset = ((py0 + y) * imgWidth + px0) * 4;
    const dstOffset = y * pw * 4;
    bufA.set(data.subarray(srcOffset, srcOffset + pw * 4), dstOffset);
  }

  // Two-pass separable box blur approximates a smooth Gaussian blur
  const passRadius = Math.max(1, Math.round(r * 0.75));
  boxBlurHorizontal(bufA, bufB, pw, ph, passRadius);
  boxBlurVertical(bufB, bufA, pw, ph, passRadius);
  boxBlurHorizontal(bufA, bufB, pw, ph, passRadius);
  boxBlurVertical(bufB, bufA, pw, ph, passRadius);

  const xEnd = Math.min(imgWidth, box.x + box.width);
  const yEnd = Math.min(imgHeight, box.y + box.height);

  for (let py = Math.max(0, box.y); py < yEnd; py += 1) {
    const patchY = py - py0;
    for (let px = Math.max(0, box.x); px < xEnd; px += 1) {
      if (predicate && !predicate(px + 0.5, py + 0.5)) continue;
      const patchIdx = (patchY * pw + (px - px0)) * 4;
      const imgIdx = (py * imgWidth + px) * 4;
      data[imgIdx] = bufA[patchIdx];
      data[imgIdx + 1] = bufA[patchIdx + 1];
      data[imgIdx + 2] = bufA[patchIdx + 2];
      data[imgIdx + 3] = bufA[patchIdx + 3];
    }
  }
}

export function applySolidRegion(
  data: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  box: PixelBox,
  rgba: readonly [number, number, number, number],
  predicate?: (px: number, py: number) => boolean,
): void {
  if (box.width <= 0 || box.height <= 0 || imgWidth <= 0 || imgHeight <= 0) return;
  const xEnd = Math.min(imgWidth, box.x + box.width);
  const yEnd = Math.min(imgHeight, box.y + box.height);

  for (let py = Math.max(0, box.y); py < yEnd; py += 1) {
    const rowOffset = py * imgWidth;
    for (let px = Math.max(0, box.x); px < xEnd; px += 1) {
      if (predicate && !predicate(px + 0.5, py + 0.5)) continue;
      const idx = (rowOffset + px) * 4;
      data[idx] = rgba[0];
      data[idx + 1] = rgba[1];
      data[idx + 2] = rgba[2];
      data[idx + 3] = rgba[3];
    }
  }
}

export function applyRedactionAction(
  data: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  action: RedactionAction,
): void {
  let box: PixelBox;
  let predicate: ((px: number, py: number) => boolean) | undefined;

  if (action.kind === 'rect') {
    box = {
      x: Math.max(0, Math.round(action.x)),
      y: Math.max(0, Math.round(action.y)),
      width: Math.max(0, Math.round(action.width)),
      height: Math.max(0, Math.round(action.height)),
    };
  } else {
    box = buildBrushBoundingBox(action.points, action.radius, imgWidth, imgHeight);
    predicate = (px, py) => isPointNearBrushStroke(px, py, action.points, action.radius);
  }

  if (box.width <= 0 || box.height <= 0) return;

  switch (action.effect) {
    case 'mosaic':
      applyMosaicRegion(
        data,
        imgWidth,
        imgHeight,
        box,
        clampIntensity('mosaic', action.intensity),
        predicate,
      );
      break;
    case 'blur':
      applyBlurRegion(
        data,
        imgWidth,
        imgHeight,
        box,
        clampIntensity('blur', action.intensity),
        predicate,
      );
      break;
    case 'black':
      applySolidRegion(data, imgWidth, imgHeight, box, [0, 0, 0, 255], predicate);
      break;
    case 'white':
      applySolidRegion(data, imgWidth, imgHeight, box, [255, 255, 255, 255], predicate);
      break;
  }
}

export function renderRedactions(
  originalPixels: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  actions: readonly RedactionAction[],
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(originalPixels);
  for (const action of actions) {
    applyRedactionAction(result, imgWidth, imgHeight, action);
  }
  return result;
}

export function calculateSafeWorkingDimensions(
  origWidth: number,
  origHeight: number,
): { width: number; height: number; downscaled: boolean } {
  const safeW = Math.max(1, Math.round(origWidth));
  const safeH = Math.max(1, Math.round(origHeight));
  let scale = 1;

  if (Math.max(safeW, safeH) > MAX_WORKING_SIDE) {
    scale = Math.min(scale, MAX_WORKING_SIDE / Math.max(safeW, safeH));
  }
  if (safeW * safeH * scale * scale > MAX_WORKING_AREA) {
    scale = Math.min(scale, Math.sqrt(MAX_WORKING_AREA / (safeW * safeH)));
  }

  if (scale >= 1) {
    return { width: safeW, height: safeH, downscaled: false };
  }
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
    downscaled: true,
  };
}

export function buildRedactedFilename(
  originalName: string,
  format: ExportImageFormat,
): string {
  const trimmed = originalName.trim();
  const lastDot = trimmed.lastIndexOf('.');
  const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed || 'image';
  const ext =
    format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
  return `${base}_redacted.${ext}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface LoadedCanvasImage {
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  downscaled: boolean;
  pixels: Uint8ClampedArray;
}

export async function loadImagePixels(file: Blob): Promise<LoadedCanvasImage> {
  let width = 0;
  let height = 0;
  let drawSource: ((ctx: CanvasRenderingContext2D, w: number, h: number) => void) | null = null;
  let cleanup = () => {};

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h);
      cleanup = () => bitmap.close();
    } catch {
      // Fall back to HTMLImageElement
    }
  }

  if (!drawSource) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('画像の読み込みに失敗しました。'));
        el.src = objectUrl;
      });
      width = img.naturalWidth;
      height = img.naturalHeight;
      drawSource = (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h);
      cleanup = () => URL.revokeObjectURL(objectUrl);
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  }

  try {
    const working = calculateSafeWorkingDimensions(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = working.width;
    canvas.height = working.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D コンテキストを初期化できませんでした。');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawSource(ctx, working.width, working.height);
    const imgData = ctx.getImageData(0, 0, working.width, working.height);
    return {
      width: working.width,
      height: working.height,
      originalWidth: width,
      originalHeight: height,
      downscaled: working.downscaled,
      pixels: new Uint8ClampedArray(imgData.data),
    };
  } finally {
    cleanup();
  }
}

export async function exportCanvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportImageFormat,
  quality: number,
): Promise<Blob> {
  let exportCanvas = canvas;
  if (format === 'image/jpeg') {
    const opaqueCanvas = document.createElement('canvas');
    opaqueCanvas.width = canvas.width;
    opaqueCanvas.height = canvas.height;
    const opaqueCtx = opaqueCanvas.getContext('2d');
    if (opaqueCtx) {
      opaqueCtx.fillStyle = '#ffffff';
      opaqueCtx.fillRect(0, 0, opaqueCanvas.width, opaqueCanvas.height);
      opaqueCtx.drawImage(canvas, 0, 0);
      exportCanvas = opaqueCanvas;
    }
  }

  const q = format === 'image/png' ? undefined : clampQuality(quality);
  return new Promise((resolve, reject) => {
    exportCanvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('画像の書き出しに失敗しました。別の保存形式をお試しください。'));
      },
      format,
      q,
    );
  });
}

export async function createSampleRedactionFile(): Promise<File> {
  const width = 960;
  const height = 600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D コンテキストを初期化できませんでした。');
  }

  // Soft studio backdrop
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, width, height);

  // Mock card / receipt / chat screen
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(64, 48, 832, 504, 24);
  ctx.fill();
  ctx.stroke();

  // Header bar
  ctx.fillStyle = '#057a55';
  ctx.beginPath();
  ctx.roundRect(64, 48, 832, 74, [24, 24, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('発送・ご連絡メモ（サンプル画像）', 96, 95);

  // Mock avatar circle (for face/icon mosaic practice)
  ctx.fillStyle = '#d1fae5';
  ctx.beginPath();
  ctx.arc(164, 212, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.arc(164, 198, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(164, 244, 30, Math.PI, 0);
  ctx.fill();

  // Mock sensitive text rows
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('受取人: 佐藤 花子 様', 248, 196);

  ctx.fillStyle = '#334155';
  ctx.font = '22px monospace';
  ctx.fillText('TEL: 090-0000-1234', 248, 242);

  // Address box
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(96, 300, 768, 142, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('お届け先住所・コード', 124, 338);
  ctx.fillStyle = '#0f172a';
  ctx.font = '24px monospace';
  ctx.fillText('〒150-0001 東京都渋谷区神宮前 1-2-3-405', 124, 382);
  ctx.fillText('伝票番号: 9988-7766-5544 / ID: demo-user-01', 124, 420);

  // Footer note
  ctx.fillStyle = '#64748b';
  ctx.font = '18px sans-serif';
  ctx.fillText('ドラッグで範囲指定・ブラシでなぞってモザイク/ぼかし/黒塗りを試せます', 96, 500);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (res) => (res ? resolve(res) : reject(new Error('サンプル画像の生成に失敗しました。'))),
      'image/png',
    );
  });
  return new File([blob], 'sample-screenshot.png', { type: 'image/png' });
}
