import { expect, test } from 'vitest';
import { exceedsPixelLimit, imageError, relativePoint } from './plans.ts';

test('accepts PNG and JPEG up to the inclusive upload limit', () => {
  for (const type of ['image/png', 'image/jpeg']) {
    expect(imageError({ type, size: 10 * 1024 * 1024 })).toBe('');
  }
});

test('applies the 25 megapixel limit to the decoded dimensions', () => {
  expect(exceedsPixelLimit(5000, 5000)).toBe(false);
  expect(exceedsPixelLimit(5001, 5000)).toBe(true);
});

test('rejects empty, oversized and unsupported uploads', () => {
  expect(imageError({ type: 'image/png', size: 0 })).toContain('vacío');
  expect(imageError({ type: 'image/jpeg', size: 10485761 })).toContain('10 MB');
  expect(imageError({ type: 'image/svg+xml', size: 5 })).toContain('PNG');
});

test('uses the rendered image origin and dimensions at any scale', () => {
  for (const width of [320, 960]) {
    const bounds = { left: 30, top: 100, width, height: width / 2 };
    expect(relativePoint(30 + width / 4, 100 + bounds.height * 0.75, bounds)).toEqual({ x: 0.25, y: 0.75 });
  }
});

test('keeps edge clicks within the inclusive coordinate range', () => {
  const bounds = { left: 10, top: 10, width: 100, height: 50 };
  expect(relativePoint(9, 61, bounds)).toEqual({ x: 0, y: 1 });
  expect(relativePoint(110, 10, bounds)).toEqual({ x: 1, y: 0 });
});
