import { expect, test } from 'vitest';
import { unavailable, type Evidence } from './evidence.ts';

const capture: Evidence = {
  id: '1', type: 'INITIAL_CAPTURE', capturedAt: '2026-01-10T12:00:00Z',
  contentUrl: '/content', suppressedAt: null,
};

test('available captures can be opened', () => {
  expect(unavailable(capture)).toBeUndefined();
});

test('missing files cannot be opened', () => {
  expect(unavailable({ ...capture, contentUrl: null })).toBe('Contenido no disponible');
});

test('suppression takes priority over a stale content link', () => {
  expect(unavailable({ ...capture, suppressedAt: capture.capturedAt })).toBe('Evidencia retirada');
});
