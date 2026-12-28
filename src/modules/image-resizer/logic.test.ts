import { describe, expect, it } from 'vitest';
import {
  buildOutputFilename,
  buildPdfFromJpeg,
  calculatePdfPageLayout,
  calculateReductionPercent,
  calculateTargetDimensions,
  clampQuality,
  detectImageFormatInfo,
  encodePngToIco,
  encodeRgbaToBmp,
  fitWithinMaxSide,
  formatBytes,
  hasHeicMagicBytes,
  hasTiffMagicBytes,
  isLossyQualityFormat,
} from './logic';

describe('image-resizer logic', () => {
  it('preserves aspect ratio when width changes', () => {
    expect(
      calculateTargetDimensions({
        origWidth: 2000,
        origHeight: 1000,
        targetWidth: 800,
        targetHeight: 1000,
        lockAspect: true,
        changedAxis: 'width',
      }),
    ).toEqual({ width: 800, height: 400 });
  });

  it('preserves aspect ratio when height changes', () => {
    expect(
      calculateTargetDimensions({
        origWidth: 1600,
        origHeight: 1200,
        targetWidth: 1600,
        targetHeight: 600,
        lockAspect: true,
        changedAxis: 'height',
      }),
    ).toEqual({ width: 800, height: 600 });
  });

  it('allows independent dimensions when aspect lock is off', () => {
    expect(
      calculateTargetDimensions({
        origWidth: 1600,
        origHeight: 1200,
        targetWidth: 500,
        targetHeight: 500,
        lockAspect: false,
        changedAxis: 'width',
      }),
    ).toEqual({ width: 500, height: 500 });
  });

  it('fits images within max side without upscaling smaller images', () => {
    expect(fitWithinMaxSide(4000, 2000, 1280)).toEqual({ width: 1280, height: 640 });
    expect(fitWithinMaxSide(600, 800, 1280)).toEqual({ width: 600, height: 800 });
    expect(fitWithinMaxSide(1200, 2400, 800)).toEqual({ width: 400, height: 800 });
  });

  it('clamps quality between 0.1 and 1.0', () => {
    expect(clampQuality(0)).toBe(0.1);
    expect(clampQuality(1.5)).toBe(1);
    expect(clampQuality(0.82)).toBe(0.82);
  });

  it('builds safe output filenames with target extension', () => {
    expect(buildOutputFilename('photo.PNG', 'image/webp')).toBe('photo-resized.webp');
    expect(buildOutputFilename('my:shot?.png', 'image/jpeg')).toBe('my_shot_-resized.jpg');
    expect(buildOutputFilename('noext', 'image/png')).toBe('noext-resized.png');
    expect(buildOutputFilename('IMG_001.HEIC', 'application/pdf')).toBe('IMG_001.pdf');
    expect(buildOutputFilename('logo.svg', 'image/x-icon')).toBe('logo-resized.ico');
    expect(buildOutputFilename('photo.jpg', 'image/bmp')).toBe('photo-resized.bmp');
    expect(buildOutputFilename('photo.jpg', 'image/avif')).toBe('photo-resized.avif');
  });

  it('identifies lossy quality formats accurately', () => {
    expect(isLossyQualityFormat('image/webp')).toBe(true);
    expect(isLossyQualityFormat('image/jpeg')).toBe(true);
    expect(isLossyQualityFormat('image/avif')).toBe(true);
    expect(isLossyQualityFormat('application/pdf')).toBe(true);
    expect(isLossyQualityFormat('image/png')).toBe(false);
    expect(isLossyQualityFormat('image/bmp')).toBe(false);
    expect(isLossyQualityFormat('image/x-icon')).toBe(false);
  });

  it('detects HEIC, TIFF, and extension-only image files safely', () => {
    const heicHeader = new Uint8Array([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
    ]);
    expect(hasHeicMagicBytes(heicHeader)).toBe(true);
    expect(detectImageFormatInfo({ name: 'IMG_1024.HEIC', type: '' })).toMatchObject({
      supportedCandidate: true,
      isHeic: true,
    });
    expect(detectImageFormatInfo({ name: 'renamed.bin', type: '' }, heicHeader)).toMatchObject({
      supportedCandidate: true,
      isHeic: true,
    });

    const tiffHeader = new Uint8Array([0x49, 0x49, 0x2a, 0x00]);
    expect(hasTiffMagicBytes(tiffHeader)).toBe(true);
    expect(detectImageFormatInfo({ name: 'scan.tif', type: '' })).toMatchObject({
      supportedCandidate: true,
      isTiff: true,
    });

    expect(detectImageFormatInfo({ name: 'notes.txt', type: 'text/plain' }).supportedCandidate).toBe(
      false,
    );
  });

  it('encodes 24-bit BMP with row padding and white alpha compositing', () => {
    // 1x2 image -> rowStride = 4 bytes (3 bytes + 1 padding byte)
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255, // top pixel (y=0): opaque red
      0, 0, 255, 0, // bottom pixel (y=1): fully transparent -> white
    ]);
    const bmp = encodeRgbaToBmp(rgba, 1, 2);
    expect(String.fromCharCode(bmp[0], bmp[1])).toBe('BM');
    const view = new DataView(bmp.buffer);
    expect(view.getUint32(2, true)).toBe(54 + 8);
    expect(view.getInt32(18, true)).toBe(1);
    expect(view.getInt32(22, true)).toBe(2);
    // Bottom-up: row 0 in file is y=1 (white: 255,255,255), row 1 is y=0 (BGR: 0,0,255)
    expect([bmp[54], bmp[55], bmp[56]]).toEqual([255, 255, 255]);
    expect([bmp[58], bmp[59], bmp[60]]).toEqual([0, 0, 255]);
  });

  it('encodes PNG bytes into a valid ICO container', () => {
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ico = encodePngToIco(fakePng, 256, 64);
    const view = new DataView(ico.buffer);
    expect(view.getUint16(2, true)).toBe(1); // type = ICO
    expect(view.getUint16(4, true)).toBe(1); // count = 1
    expect(ico[6]).toBe(0); // 256 stored as 0 in ICO spec
    expect(ico[7]).toBe(64);
    expect(view.getUint32(14, true)).toBe(fakePng.length);
    expect(view.getUint32(18, true)).toBe(22);
    expect(Array.from(ico.slice(22))).toEqual(Array.from(fakePng));
  });

  it('calculates PDF page layout and builds a valid PDF with accurate xref offsets', () => {
    const landscapeLayout = calculatePdfPageLayout(1600, 1000, 'a4-auto');
    expect(landscapeLayout.orientationLabel).toBe('A4 横');
    expect(landscapeLayout.pageWidthPt).toBeGreaterThan(landscapeLayout.pageHeightPt);

    const fitLayout = calculatePdfPageLayout(800, 400, 'fit');
    expect(fitLayout.pageWidthPt).toBe(600);
    expect(fitLayout.pageHeightPt).toBe(300);

    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildPdfFromJpeg(fakeJpeg, 800, 600, 'a4-auto');
    const text = new TextDecoder('latin1').decode(pdf);

    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/Filter /DCTDecode');
    expect(text).toContain('/Width 800 /Height 600');
    expect(text.endsWith('%%EOF\n')).toBe(true);

    // Verify each xref offset points to the exact object header
    const xrefMatch = text.match(/xref\n0 6\n0000000000 65535 f \n([\s\S]*?)trailer/);
    expect(xrefMatch).not.toBeNull();
    const lines = xrefMatch![1].trim().split('\n');
    expect(lines).toHaveLength(5);
    lines.forEach((line, idx) => {
      const offset = Number.parseInt(line.slice(0, 10), 10);
      expect(text.slice(offset, offset + 7)).toBe(`${idx + 1} 0 obj`);
    });
  });

  it('formats bytes and calculates reduction percentage', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.50 MB');
    expect(calculateReductionPercent(1000, 250)).toBe(75);
    expect(calculateReductionPercent(1000, 1200)).toBe(-20);
  });
});
