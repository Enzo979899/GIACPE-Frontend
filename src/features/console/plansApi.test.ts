import { expect, test, vi } from 'vitest';
import { write, readJson } from '../../shared/http/client.ts';
import { camerasApi } from '../cameras/camerasApi.ts';
import { planAssignmentsApi } from '../users/planAssignmentsApi.ts';
import { plansApi } from './plansApi.ts';

vi.mock('../../shared/http/client.ts', () => ({ write: vi.fn(), readJson: vi.fn() }));

test('camera creation returns only position fields in one request', async () => {
  const position = { targetId: 'a', x: 0.5, y: 0.5 };
  vi.mocked(write).mockResolvedValueOnce({ ...position, ingestionToken: 'test-only' });
  const input = { technicalReference: 'CAM', status: 'ACTIVE' } as const;
  expect(await plansApi.createCamera('p', input)).toStrictEqual(position);
  expect(write).toHaveBeenCalledExactlyOnceWith('POST', '/api/plans/p/cameras', input);
});

test('removing a position and deleting a camera target different resources', async () => {
  vi.clearAllMocks();
  await plansApi.removePosition('p', 'c');
  await camerasApi.delete('c');
  expect(vi.mocked(write).mock.calls).toEqual([
    ['DELETE', '/api/plans/p/cameras/c'], ['DELETE', '/api/cameras/c'],
  ]);
});

test('assignment lookup supports officers without a plan', async () => {
  vi.mocked(readJson).mockResolvedValueOnce({ planId: null });
  expect(await planAssignmentsApi.get('officer')).toBeNull();
  expect(readJson).toHaveBeenCalledWith('/api/users/officer/plan');
});
