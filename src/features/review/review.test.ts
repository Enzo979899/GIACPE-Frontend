import { expect, test, vi } from 'vitest';
import { canDecide, type Alert } from './review.ts';
import { reviewApi } from './reviewApi.ts';
import { write } from '../../shared/http/client.ts';

vi.mock('../../shared/http/client.ts', () => ({ write: vi.fn() }));

const alert: Alert = {
  id: 'a', cameraId: 'c', maxPriority: 'HIGH', detectedAt: '2026-01-01T10:00:00Z',
  detectionType: 'Caída', status: 'PENDING', evidenceAvailable: false, aiReport: null,
};

test('requires a meaningful reason without evidence', () => {
  expect(canDecide(alert, '  ')).toBe(false);
  expect(canDecide(alert, 'Verificación presencial')).toBe(true);
  expect(canDecide({ ...alert, evidenceAvailable: true }, '')).toBe(true);
});

test('rejects repeated decisions', () => {
  expect(canDecide({ ...alert, status: 'CONFIRMED' }, 'Motivo')).toBe(false);
  expect(canDecide({ ...alert, status: 'DISCARDED' }, 'Motivo')).toBe(false);
});

test('sends a single decision and returns the created incident', async () => {
  vi.mocked(write).mockResolvedValueOnce({ id: 'i' });
  expect(await reviewApi.decide('a', 'confirmation', ' ')).toEqual({ id: 'i' });
  expect(write).toHaveBeenCalledExactlyOnceWith('POST', '/api/alerts/a/confirmation', { justification: null });
});
