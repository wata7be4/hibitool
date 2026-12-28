import { describe, expect, it } from 'vitest';
import {
  buildOutputFilename,
  calculateReductionPercent,
  calculateTargetDimensions,
  clampQuality,
  fitWithinMaxSide,
  formatBytes,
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
  });

  it('formats bytes and calculates reduction percentage', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.50 MB');
    expect(calculateReductionPercent(1000, 250)).toBe(75);
    expect(calculateReductionPercent(1000, 1200)).toBe(-20);
  });
});
