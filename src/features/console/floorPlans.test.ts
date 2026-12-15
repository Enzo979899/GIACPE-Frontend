import { expect, test } from 'vitest';
import { imageError } from './floorPlans.ts';

test('accepts PNG and JPEG up to the inclusive upload limit', () => {
  for (const type of ['image/png', 'image/jpeg']) {
    expect(imageError({ type, size: 10 * 1024 * 1024 })).toBe('');
  }
});

test('rejects empty, oversized and unsupported uploads', () => {
  expect(imageError({ type: 'image/png', size: 0 })).toContain('vacío');
  expect(imageError({ type: 'image/jpeg', size: 10485761 })).toContain('10 MB');
  expect(imageError({ type: 'image/svg+xml', size: 5 })).toContain('PNG');
});
