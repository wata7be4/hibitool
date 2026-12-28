export type OutputImageFormat = 'image/webp' | 'image/jpeg' | 'image/png';

export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 8192;

export interface DimensionInput {
  origWidth: number;
  origHeight: number;
  targetWidth: number;
  targetHeight: number;
  lockAspect: boolean;
  changedAxis: 'width' | 'height';
}

export interface Dimensions {
  width: number;
  height: number;
}

export function clampDimension(value: number): number {
  if (!Number.isFinite(value)) return MIN_DIMENSION;
  return Math.min(MAX_DIMENSION, Math.max(MIN_DIMENSION, Math.round(value)));
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 0.85;
  return Math.min(1, Math.max(0.1, Number(quality.toFixed(2))));
}

export function calculateTargetDimensions(input: DimensionInput): Dimensions {
  const safeOrigW = Math.max(1, input.origWidth);
  const safeOrigH = Math.max(1, input.origHeight);
  const ratio = safeOrigW / safeOrigH;

  if (!input.lockAspect) {
    return {
      width: clampDimension(input.targetWidth),
      height: clampDimension(input.targetHeight),
    };
  }

  if (input.changedAxis === 'width') {
    const width = clampDimension(input.targetWidth);
    const height = clampDimension(width / ratio);
    return { width, height };
  }

  const height = clampDimension(input.targetHeight);
  const width = clampDimension(height * ratio);
  return { width, height };
}

export function fitWithinMaxSide(
  origWidth: number,
  origHeight: number,
  maxSide: number,
): Dimensions {
  const safeOrigW = Math.max(1, origWidth);
  const safeOrigH = Math.max(1, origHeight);
  const limit = clampDimension(maxSide);
  const longest = Math.max(safeOrigW, safeOrigH);

  if (longest <= limit) {
    return { width: Math.round(safeOrigW), height: Math.round(safeOrigH) };
  }

  const scale = limit / longest;
  return {
    width: clampDimension(safeOrigW * scale),
    height: clampDimension(safeOrigH * scale),
  };
}

export function formatToExtension(format: OutputImageFormat): string {
  switch (format) {
    case 'image/webp':
      return 'webp';
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
  }
}

export function buildOutputFilename(originalName: string, format: OutputImageFormat): string {
  const trimmed = originalName.trim() || 'image';
  const lastDot = trimmed.lastIndexOf('.');
  const baseName = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  const safeBase = baseName.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'image';
  return `${safeBase}-resized.${formatToExtension(format)}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function calculateReductionPercent(originalBytes: number, outputBytes: number): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return 0;
  return Math.round(((originalBytes - outputBytes) / originalBytes) * 100);
}

export interface ResizeOptions {
  width: number;
  height: number;
  format: OutputImageFormat;
  quality: number;
}

export async function loadImageDimensions(file: File): Promise<Dimensions> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像の読み込みに失敗しました。'));
    img.src = src;
  });
}

export async function resizeImageInBrowser(
  file: File,
  options: ResizeOptions,
): Promise<{ blob: Blob; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    const width = clampDimension(options.width);
    const height = clampDimension(options.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D コンテキストを初期化できませんでした。');
    }

    if (options.format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const quality = options.format === 'image/png' ? undefined : clampQuality(options.quality);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('画像の変換に失敗しました。別の形式をお試しください。'));
          }
        },
        options.format,
        quality,
      );
    });

    return { blob, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function createSampleImageFile(): Promise<File> {
  const width = 1600;
  const height = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D コンテキストを初期化できませんでした。');
  }

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#057a55');
  grad.addColorStop(1, '#34d399');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft geometric shapes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(1240, 300, 320, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.arc(360, 820, 420, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = 'bold 92px sans-serif';
  ctx.fillText('hibitool sample', 120, 450);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = '38px sans-serif';
  ctx.fillText('1600 × 1000 PNG · Generated locally in your browser', 120, 528);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('サンプル画像の生成に失敗しました。'))),
      'image/png',
    );
  });

  return new File([blob], 'hibitool-sample.png', { type: 'image/png' });
}
