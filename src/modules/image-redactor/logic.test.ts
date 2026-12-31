import { describe, expect, it } from 'vitest';
import {
  applyBlurRegion,
  applyMosaicRegion,
  buildBrushBoundingBox,
  buildRedactedFilename,
  calculateSafeWorkingDimensions,
  clampBrushRadius,
  clampIntensity,
  clientToCanvasCoords,
  formatBytes,
  isPointNearBrushStroke,
  normalizeRect,
  renderRedactions,
  simplifyBrushPoints,
} from './logic';

function createSolidBuffer(
  width: number,
  height: number,
  rgba: [number, number, number, number],
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const idx = i * 4;
    data[idx] = rgba[0];
    data[idx + 1] = rgba[1];
    data[idx + 2] = rgba[2];
    data[idx + 3] = rgba[3];
  }
  return data;
}

describe('image-redactor/logic', () => {
  it('normalizes dragged rectangles regardless of direction and clamps to bounds', () => {
    expect(
      normalizeRect({ x: 80, y: 90 }, { x: 20, y: 10 }, 100, 100),
    ).toEqual({ x: 20, y: 10, width: 60, height: 80 });

    expect(
      normalizeRect({ x: -15, y: 50 }, { x: 140, y: 120 }, 100, 100),
    ).toEqual({ x: 0, y: 50, width: 100, height: 50 });
  });

  it('converts scaled DOM pointer coordinates into canvas pixel coordinates', () => {
    const point = clientToCanvasCoords(
      250,
      150,
      { left: 50, top: 50, width: 400, height: 200 },
      800,
      400,
    );
    expect(point).toEqual({ x: 400, y: 200 });

    expect(
      clientToCanvasCoords(10, 10, { left: 0, top: 0, width: 0, height: 0 }, 800, 400),
    ).toEqual({ x: 0, y: 0 });
  });

  it('simplifies brush points, builds bounding box, and checks stroke proximity', () => {
    const simplified = simplifyBrushPoints(
      [
        { x: 10, y: 10 },
        { x: 11, y: 11 },
        { x: 25, y: 10 },
        { x: 26, y: 11 },
      ],
      4,
    );
    expect(simplified).toEqual([
      { x: 10, y: 10 },
      { x: 25, y: 10 },
      { x: 26, y: 11 },
    ]);

    const box = buildBrushBoundingBox(
      [
        { x: 10, y: 20 },
        { x: 40, y: 30 },
      ],
      5,
      100,
      100,
    );
    expect(box).toEqual({ x: 5, y: 15, width: 40, height: 20 });

    expect(
      isPointNearBrushStroke(
        25,
        25,
        [
          { x: 10, y: 25 },
          { x: 40, y: 25 },
        ],
        4,
      ),
    ).toBe(true);
    expect(
      isPointNearBrushStroke(
        25,
        40,
        [
          { x: 10, y: 25 },
          { x: 40, y: 25 },
        ],
        4,
      ),
    ).toBe(false);
  });

  it('applies mosaic averaging strictly within the target box', () => {
    const width = 4;
    const height = 4;
    const data = createSolidBuffer(width, height, [10, 20, 30, 255]);
    // Set top-left 2x2 block: two black pixels, two white pixels -> average 128
    for (let y = 0; y < 2; y += 1) {
      for (let x = 0; x < 2; x += 1) {
        const idx = (y * width + x) * 4;
        const val = x === 0 ? 0 : 255;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }

    applyMosaicRegion(data, width, height, { x: 0, y: 0, width: 2, height: 2 }, 2);

    // Inside 2x2 block becomes uniform ~128
    for (let y = 0; y < 2; y += 1) {
      for (let x = 0; x < 2; x += 1) {
        const idx = (y * width + x) * 4;
        expect(data[idx]).toBe(128);
        expect(data[idx + 1]).toBe(128);
        expect(data[idx + 2]).toBe(128);
      }
    }
    // Outside pixel (3, 3) stays untouched
    const outsideIdx = (3 * width + 3) * 4;
    expect(data[outsideIdx]).toBe(10);
    expect(data[outsideIdx + 1]).toBe(20);
    expect(data[outsideIdx + 2]).toBe(30);
  });

  it('applies blur smoothly inside the box without altering pixels outside', () => {
    const width = 12;
    const height = 12;
    const data = createSolidBuffer(width, height, [0, 0, 0, 255]);
    // Make right half white inside box [2..9, 2..9]
    for (let y = 2; y < 10; y += 1) {
      for (let x = 6; x < 10; x += 1) {
        const idx = (y * width + x) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
      }
    }

    applyBlurRegion(data, width, height, { x: 2, y: 2, width: 8, height: 8 }, 4);

    // Boundary pixel at (5, 5) should now have intermediate gray values > 0 and < 255
    const midIdx = (5 * width + 5) * 4;
    expect(data[midIdx]).toBeGreaterThan(20);
    expect(data[midIdx]).toBeLessThan(230);

    // Pixel at (0, 0) outside box remains untouched
    expect(data[0]).toBe(0);
    expect(data[1]).toBe(0);
    expect(data[2]).toBe(0);
  });

  it('renders black/white rect and brush actions without mutating original buffer', () => {
    const width = 10;
    const height = 10;
    const original = createSolidBuffer(width, height, [100, 150, 200, 255]);
    const snapshot = new Uint8ClampedArray(original);

    const output = renderRedactions(original, width, height, [
      {
        kind: 'rect',
        effect: 'black',
        intensity: 16,
        x: 0,
        y: 0,
        width: 3,
        height: 3,
      },
      {
        kind: 'brush',
        effect: 'white',
        intensity: 16,
        radius: 2,
        points: [{ x: 7.5, y: 7.5 }],
      },
    ]);

    // Original buffer untouched
    expect(original).toEqual(snapshot);

    // Top-left (1,1) is pure black
    const blackIdx = (1 * width + 1) * 4;
    expect([output[blackIdx], output[blackIdx + 1], output[blackIdx + 2], output[blackIdx + 3]]).toEqual([
      0, 0, 0, 255,
    ]);

    // Brush center (7,7) is pure white
    const whiteIdx = (7 * width + 7) * 4;
    expect([output[whiteIdx], output[whiteIdx + 1], output[whiteIdx + 2], output[whiteIdx + 3]]).toEqual([
      255, 255, 255, 255,
    ]);

    // Untouched corner (9,0) remains original color
    const untouchedIdx = (0 * width + 9) * 4;
    expect([
      output[untouchedIdx],
      output[untouchedIdx + 1],
      output[untouchedIdx + 2],
    ]).toEqual([100, 150, 200]);
  });

  it('clamps intensities, working dimensions, and formats filenames', () => {
    expect(clampIntensity('mosaic', 2)).toBe(4);
    expect(clampIntensity('mosaic', 100)).toBe(64);
    expect(clampIntensity('blur', 1)).toBe(2);
    expect(clampIntensity('blur', 99)).toBe(40);
    expect(clampBrushRadius(1)).toBe(4);
    expect(clampBrushRadius(500)).toBe(120);

    expect(calculateSafeWorkingDimensions(1600, 900)).toEqual({
      width: 1600,
      height: 900,
      downscaled: false,
    });
    const large = calculateSafeWorkingDimensions(6400, 3200);
    expect(large.downscaled).toBe(true);
    expect(large.width).toBe(3200);
    expect(large.height).toBe(1600);

    expect(buildRedactedFilename('receipt.JPG', 'image/png')).toBe('receipt_redacted.png');
    expect(buildRedactedFilename('photo.png', 'image/jpeg')).toBe('photo_redacted.jpg');
    expect(buildRedactedFilename('chat', 'image/webp')).toBe('chat_redacted.webp');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });
});
