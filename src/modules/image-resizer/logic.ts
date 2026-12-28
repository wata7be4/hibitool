export type OutputImageFormat =
  | 'image/webp'
  | 'image/jpeg'
  | 'image/png'
  | 'image/avif'
  | 'image/bmp'
  | 'image/x-icon'
  | 'application/pdf';

export type PdfPagePreset = 'fit' | 'a4-auto' | 'a4-portrait' | 'a4-landscape';

export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 8192;
export const ICO_MAX_SIDE = 256;

const A4_SHORT_PT = 595.28;
const A4_LONG_PT = 841.89;
const A4_MARGIN_PT = 24;

const KNOWN_IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'svg',
  'ico',
  'avif',
  'heic',
  'heif',
  'tif',
  'tiff',
]);

const HEIC_FTYP_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'mif1',
  'msf1',
  'heim',
  'heis',
  'hevm',
  'hevs',
]);

export interface ImageFormatInfo {
  supportedCandidate: boolean;
  extension: string;
  kindLabel: string;
  isHeic: boolean;
  isTiff: boolean;
  isSvg: boolean;
}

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

export interface PdfPageLayout {
  pageWidthPt: number;
  pageHeightPt: number;
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
  orientationLabel: string;
}

export function extractFileExtension(filename: string): string {
  const trimmed = filename.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return '';
  return trimmed.slice(lastDot + 1).toLowerCase();
}

export function hasHeicMagicBytes(bytes?: Uint8Array): boolean {
  if (!bytes || bytes.length < 12) return false;
  const boxType = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (boxType !== 'ftyp') return false;
  const majorBrand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
  return HEIC_FTYP_BRANDS.has(majorBrand);
}

export function hasTiffMagicBytes(bytes?: Uint8Array): boolean {
  if (!bytes || bytes.length < 4) return false;
  const littleEndian =
    bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00;
  const bigEndian =
    bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a;
  return littleEndian || bigEndian;
}

export function detectImageFormatInfo(
  file: { name: string; type: string },
  headerBytes?: Uint8Array,
): ImageFormatInfo {
  const mime = (file.type || '').trim().toLowerCase();
  const ext = extractFileExtension(file.name);
  const heicByMagic = hasHeicMagicBytes(headerBytes);
  const tiffByMagic = hasTiffMagicBytes(headerBytes);

  const isHeic =
    heicByMagic ||
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence' ||
    ext === 'heic' ||
    ext === 'heif';

  const isTiff =
    tiffByMagic || mime === 'image/tiff' || ext === 'tif' || ext === 'tiff';

  const isSvg = mime === 'image/svg+xml' || ext === 'svg';

  const supportedCandidate =
    mime.startsWith('image/') ||
    KNOWN_IMAGE_EXTENSIONS.has(ext) ||
    heicByMagic ||
    tiffByMagic;

  let kindLabel = '画像';
  if (isHeic) kindLabel = 'HEIC / HEIF（iPhone形式）';
  else if (isTiff) kindLabel = 'TIFF';
  else if (isSvg) kindLabel = 'SVG';
  else if (mime === 'image/avif' || ext === 'avif') kindLabel = 'AVIF';
  else if (mime === 'image/webp' || ext === 'webp') kindLabel = 'WebP';
  else if (mime === 'image/png' || ext === 'png') kindLabel = 'PNG';
  else if (mime === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') kindLabel = 'JPEG';
  else if (mime === 'image/bmp' || ext === 'bmp') kindLabel = 'BMP';
  else if (mime === 'image/gif' || ext === 'gif') kindLabel = 'GIF';
  else if (mime === 'image/x-icon' || mime === 'image/vnd.microsoft.icon' || ext === 'ico') {
    kindLabel = 'ICO';
  }

  return {
    supportedCandidate,
    extension: ext,
    kindLabel,
    isHeic,
    isTiff,
    isSvg,
  };
}

export async function readFileHeaderBytes(file: Blob, length = 16): Promise<Uint8Array> {
  try {
    const slice = file.slice(0, length);
    const buffer = await slice.arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return new Uint8Array(0);
  }
}

export function clampDimension(value: number): number {
  if (!Number.isFinite(value)) return MIN_DIMENSION;
  return Math.min(MAX_DIMENSION, Math.max(MIN_DIMENSION, Math.round(value)));
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 0.85;
  return Math.min(1, Math.max(0.1, Number(quality.toFixed(2))));
}

export function isLossyQualityFormat(format: OutputImageFormat): boolean {
  return (
    format === 'image/webp' ||
    format === 'image/jpeg' ||
    format === 'image/avif' ||
    format === 'application/pdf'
  );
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
    case 'image/avif':
      return 'avif';
    case 'image/bmp':
      return 'bmp';
    case 'image/x-icon':
      return 'ico';
    case 'application/pdf':
      return 'pdf';
  }
}

export function buildOutputFilename(originalName: string, format: OutputImageFormat): string {
  const trimmed = originalName.trim() || 'image';
  const lastDot = trimmed.lastIndexOf('.');
  const baseName = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  const safeBase = baseName.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'image';
  const ext = formatToExtension(format);
  if (format === 'application/pdf') {
    return `${safeBase}.${ext}`;
  }
  return `${safeBase}-resized.${ext}`;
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

/**
 * Pure-TS 24-bit uncompressed BMP encoder (alpha composited onto white).
 */
export function encodeRgbaToBmp(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const safeW = clampDimension(width);
  const safeH = clampDimension(height);
  if (rgba.length < safeW * safeH * 4) {
    throw new Error('BMP エンコード用のピクセルデータが不足しています。');
  }

  const rowStride = Math.ceil((safeW * 3) / 4) * 4;
  const pixelDataSize = rowStride * safeH;
  const fileHeaderSize = 14;
  const infoHeaderSize = 40;
  const dataOffset = fileHeaderSize + infoHeaderSize;
  const fileSize = dataOffset + pixelDataSize;

  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  // BITMAPFILEHEADER
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, 0, true);
  view.setUint32(10, dataOffset, true);

  // BITMAPINFOHEADER
  view.setUint32(14, infoHeaderSize, true);
  view.setInt32(18, safeW, true);
  view.setInt32(22, safeH, true); // positive = bottom-up
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // 24bpp
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelDataSize, true);
  view.setInt32(38, 2835, true); // 72 DPI
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  for (let y = 0; y < safeH; y += 1) {
    const srcY = safeH - 1 - y;
    const dstRowOffset = dataOffset + y * rowStride;
    for (let x = 0; x < safeW; x += 1) {
      const srcIdx = (srcY * safeW + x) * 4;
      const r = rgba[srcIdx];
      const g = rgba[srcIdx + 1];
      const b = rgba[srcIdx + 2];
      const a = rgba[srcIdx + 3];

      const dstIdx = dstRowOffset + x * 3;
      if (a === 255) {
        out[dstIdx] = b;
        out[dstIdx + 1] = g;
        out[dstIdx + 2] = r;
      } else {
        const inv = 255 - a;
        out[dstIdx] = Math.round((b * a + 255 * inv) / 255);
        out[dstIdx + 1] = Math.round((g * a + 255 * inv) / 255);
        out[dstIdx + 2] = Math.round((r * a + 255 * inv) / 255);
      }
    }
  }

  return out;
}

/**
 * Pure-TS Vista+ ICO encoder wrapping PNG bytes (max 256x256).
 */
export function encodePngToIco(pngBytes: Uint8Array, width: number, height: number): Uint8Array {
  if (pngBytes.length === 0) {
    throw new Error('ICO エンコード用の PNG データが空です。');
  }
  const safeW = Math.min(ICO_MAX_SIDE, Math.max(1, Math.round(width)));
  const safeH = Math.min(ICO_MAX_SIDE, Math.max(1, Math.round(height)));

  const headerSize = 6 + 16;
  const out = new Uint8Array(headerSize + pngBytes.length);
  const view = new DataView(out.buffer);

  // ICONDIR
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type = 1 (ICO)
  view.setUint16(4, 1, true); // image count = 1

  // ICONDIRENTRY
  out[6] = safeW >= 256 ? 0 : safeW;
  out[7] = safeH >= 256 ? 0 : safeH;
  out[8] = 0; // palette colors
  out[9] = 0; // reserved
  view.setUint16(10, 1, true); // color planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, pngBytes.length, true); // bytes in resource
  view.setUint32(18, headerSize, true); // offset of image data

  out.set(pngBytes, headerSize);
  return out;
}

function roundPt(value: number): number {
  return Number(value.toFixed(2));
}

export function calculatePdfPageLayout(
  pixelWidth: number,
  pixelHeight: number,
  preset: PdfPagePreset,
): PdfPageLayout {
  const safeW = Math.max(1, Math.round(pixelWidth));
  const safeH = Math.max(1, Math.round(pixelHeight));

  if (preset === 'fit') {
    const pageWidthPt = Math.max(1, roundPt(safeW * 0.75));
    const pageHeightPt = Math.max(1, roundPt(safeH * 0.75));
    return {
      pageWidthPt,
      pageHeightPt,
      drawX: 0,
      drawY: 0,
      drawWidth: pageWidthPt,
      drawHeight: pageHeightPt,
      orientationLabel: `画像サイズ (${Math.round(pageWidthPt)} × ${Math.round(pageHeightPt)} pt)`,
    };
  }

  const useLandscape =
    preset === 'a4-landscape' || (preset === 'a4-auto' && safeW > safeH);
  const pageWidthPt = useLandscape ? A4_LONG_PT : A4_SHORT_PT;
  const pageHeightPt = useLandscape ? A4_SHORT_PT : A4_LONG_PT;
  const availW = pageWidthPt - A4_MARGIN_PT * 2;
  const availH = pageHeightPt - A4_MARGIN_PT * 2;
  const scale = Math.min(availW / safeW, availH / safeH);
  const drawWidth = roundPt(safeW * scale);
  const drawHeight = roundPt(safeH * scale);
  const drawX = roundPt((pageWidthPt - drawWidth) / 2);
  const drawY = roundPt((pageHeightPt - drawHeight) / 2);

  return {
    pageWidthPt,
    pageHeightPt,
    drawX,
    drawY,
    drawWidth,
    drawHeight,
    orientationLabel: useLandscape ? 'A4 横' : 'A4 縦',
  };
}

/**
 * Pure-TS PDF 1.4 generator embedding a baseline JPEG stream (/DCTDecode).
 */
export function buildPdfFromJpeg(
  jpegBytes: Uint8Array,
  pixelWidth: number,
  pixelHeight: number,
  preset: PdfPagePreset = 'a4-auto',
): Uint8Array {
  if (jpegBytes.length === 0) {
    throw new Error('PDF 生成用の JPEG データが空です。');
  }
  const safeW = clampDimension(pixelWidth);
  const safeH = clampDimension(pixelHeight);
  const layout = calculatePdfPageLayout(safeW, safeH, preset);
  const encoder = new TextEncoder();

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    totalBytes += bytes.length;
  };
  const pushText = (text: string) => {
    pushBytes(encoder.encode(text));
  };

  // PDF 1.4 binary header
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const offsets: number[] = [0];

  offsets.push(totalBytes);
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(totalBytes);
  pushText('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(totalBytes);
  pushText(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${layout.pageWidthPt} ${layout.pageHeightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  offsets.push(totalBytes);
  pushText(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${safeW} /Height ${safeH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushText('\nendstream\nendobj\n');

  const contentStream = `q\n${layout.drawWidth} 0 0 ${layout.drawHeight} ${layout.drawX} ${layout.drawY} cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);

  offsets.push(totalBytes);
  pushText(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushText('endstream\nendobj\n');

  const xrefOffset = totalBytes;
  pushText(`xref\n0 ${offsets.length}\n`);
  pushText('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i += 1) {
    pushText(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  const result = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  return result;
}

export interface ResizeOptions {
  width: number;
  height: number;
  format: OutputImageFormat;
  quality: number;
  pdfPagePreset?: PdfPagePreset;
}

export interface ResizeResult {
  blob: Blob;
  width: number;
  height: number;
  previewBlob?: Blob;
  metaNote?: string;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像の読み込みに失敗しました。'));
    img.src = src;
  });
}

function buildDecodeFailureError(info: ImageFormatInfo): Error {
  if (info.isHeic) {
    return new Error(
      'このブラウザは iPhone の HEIC/HEIF 形式の直接デコードに対応していません（Safari / macOS / iOS ではそのまま変換できます）。Chrome 等をお使いの場合は、iPhone の共有設定で「互換性のある形式（JPEG）」を選択するか Safari でお試しください。',
    );
  }
  if (info.isTiff) {
    return new Error(
      'このブラウザは TIFF 形式のデコードに対応していません。Safari などの対応ブラウザ、または PNG / JPEG 形式でお試しください。',
    );
  }
  return new Error(
    '画像の読み込みに失敗しました。対応していない形式か、ファイルが破損している可能性があります。',
  );
}

interface DecodedImageSource {
  width: number;
  height: number;
  drawTo: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  cleanup: () => void;
}

async function decodeImageSource(file: File): Promise<DecodedImageSource> {
  const headerBytes = await readFileHeaderBytes(file);
  const info = detectImageFormatInfo(file, headerBytes);

  if (!info.isSvg && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        drawTo: (ctx, width, height) => {
          ctx.drawImage(bitmap, 0, 0, width, height);
        },
        cleanup: () => {
          bitmap.close();
        },
      };
    } catch {
      // Fall through to HTMLImageElement decoding
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      drawTo: (ctx, width, height) => {
        ctx.drawImage(img, 0, 0, width, height);
      },
      cleanup: () => {
        URL.revokeObjectURL(objectUrl);
      },
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    throw buildDecodeFailureError(info);
  }
}

export async function loadImageDimensions(file: File): Promise<Dimensions> {
  const decoded = await decodeImageSource(file);
  try {
    return { width: decoded.width, height: decoded.height };
  } finally {
    decoded.cleanup();
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('画像の変換に失敗しました。別の形式をお試しください。'));
        }
      },
      mimeType,
      quality,
    );
  });
}

export async function detectCanvasFormatSupport(
  mimeType: 'image/webp' | 'image/avif',
): Promise<boolean> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.fillStyle = '#057a55';
    ctx.fillRect(0, 0, 2, 2);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), mimeType, 0.8);
    });
    return blob?.type === mimeType;
  } catch {
    return false;
  }
}

export async function resizeImageInBrowser(
  file: File,
  options: ResizeOptions,
): Promise<ResizeResult> {
  const decoded = await decodeImageSource(file);
  try {
    let width = clampDimension(options.width);
    let height = clampDimension(options.height);
    let metaNote: string | undefined;

    if (options.format === 'image/x-icon' && (width > ICO_MAX_SIDE || height > ICO_MAX_SIDE)) {
      const fitted = fitWithinMaxSide(width, height, ICO_MAX_SIDE);
      width = fitted.width;
      height = fitted.height;
      metaNote = `ICO 仕様に合わせて ${width} × ${height} px に調整`;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D コンテキストを初期化できませんでした。');
    }

    if (
      options.format === 'image/jpeg' ||
      options.format === 'image/bmp' ||
      options.format === 'application/pdf'
    ) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.drawTo(ctx, width, height);

    if (options.format === 'image/bmp') {
      const imageData = ctx.getImageData(0, 0, width, height);
      const bmpBytes = encodeRgbaToBmp(imageData.data, width, height);
      const bmpCopy = new Uint8Array(bmpBytes);
      return {
        blob: new Blob([bmpCopy], { type: 'image/bmp' }),
        width,
        height,
      };
    }

    if (options.format === 'image/x-icon') {
      const pngBlob = await canvasToBlob(canvas, 'image/png');
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
      const icoBytes = encodePngToIco(pngBytes, width, height);
      const icoCopy = new Uint8Array(icoBytes);
      return {
        blob: new Blob([icoCopy], { type: 'image/x-icon' }),
        width,
        height,
        previewBlob: pngBlob,
        metaNote,
      };
    }

    if (options.format === 'application/pdf') {
      const quality = clampQuality(options.quality);
      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const preset = options.pdfPagePreset ?? 'a4-auto';
      const layout = calculatePdfPageLayout(width, height, preset);
      const pdfBytes = buildPdfFromJpeg(jpegBytes, width, height, preset);
      const pdfCopy = new Uint8Array(pdfBytes);
      return {
        blob: new Blob([pdfCopy], { type: 'application/pdf' }),
        width,
        height,
        previewBlob: jpegBlob,
        metaNote: `1ページ PDF / ${layout.orientationLabel}`,
      };
    }

    const quality = isLossyQualityFormat(options.format)
      ? clampQuality(options.quality)
      : undefined;
    const blob = await canvasToBlob(canvas, options.format, quality);

    if (options.format === 'image/avif' && blob.type !== 'image/avif') {
      throw new Error(
        'このブラウザは AVIF 形式での書き出しに対応していません。WebP または JPEG をお選びください。',
      );
    }

    return { blob, width, height };
  } finally {
    decoded.cleanup();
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
