import { expect, test, vi } from 'vitest';
import { elapsed, keyOf, activeEntries, activeMarkers, matches, validRange, type Entry } from './activeAttention.ts';
import { attentionApi } from './attentionApi.ts';
import { readJson } from '../../shared/http/client.ts';

vi.mock('../../shared/http/client.ts', () => ({ readJson: vi.fn() }));

const item: Entry = {
  id: '1', type: 'ALERT', status: 'PENDING', maxPriority: 'HIGH',
  zoneId: 'z', cameraId: 'c', detectedAt: '2026-01-10T12:00:00Z', responsibleOfficerId: null,
};

test('uses the three read endpoints with cancellation', async () => {
  const { signal } = new AbortController();
  await Promise.all([attentionApi.list(signal), attentionApi.summary(signal), attentionApi.markers(signal)]);
  expect(vi.mocked(readJson).mock.calls).toEqual([
    ['/api/dashboard/active-attention', signal], ['/api/dashboard/summary', signal], ['/api/map/markers', signal],
  ]);
});

test('combines all criteria without mutating the entry', () => {
  const filters = { type: 'ALERT', status: 'PENDING', priority: 'HIGH', zoneId: 'z', cameraId: 'c' };
  expect(matches(item, filters)).toBe(true);
  for (const key of Object.keys(filters)) expect(matches(item, { ...filters, [key]: 'other' })).toBe(false);
  expect(matches({ ...item, zoneId: null }, {})).toBe(true);
});

test('includes the start and excludes the end like the operational query', () => {
  expect(matches(item, { from: '2026-01-10T13:00:00+01:00' })).toBe(true);
  expect(matches(item, { to: item.detectedAt })).toBe(false);
  expect(validRange({ from: item.detectedAt, to: item.detectedAt })).toBe(false);
  expect(validRange({ from: item.detectedAt })).toBe(true);
});

test('distinguishes cases and reports sharing an identifier', () => {
  expect(new Set([item, { ...item, type: 'INCIDENT' as const }, { ...item, id: '2' }].map(keyOf)).size).toBe(3);
  expect(keyOf({ incidentId: '1', alertId: '2', detectedAt: '', cameraId: 'c', zoneId: null })).toBe('report1');
});

test('handles clock skew and missing timestamps', () => {
  expect(elapsed(item.detectedAt, 0)).toBe('0 min');
  expect(elapsed(item.detectedAt, Date.parse(item.detectedAt) + 3900000)).toBe('1 h 5 min');
  expect(elapsed('invalid', 0)).toBe('Fecha desconocida');
});

test('marker access requires matching camera, type and id and uses current list data', () => {
  const group = { cameraId: 'c', total: 1, maxPriority: item.maxPriority, members: [item] };
  const current = { ...item, maxPriority: 'LOW' as const };
  expect(activeMarkers([group], [current, { ...item, type: 'INCIDENT' },
    { ...item, cameraId: 'other' }, { ...item, id: '2' }])).toEqual([{ ...group, maxPriority: 'LOW', members: [current] }]);
  expect(activeMarkers([], [item])).toEqual([]);
  expect(activeMarkers([group], [])).toEqual([]);
});

test('marker totals and severity exclude stale and duplicate members', () => {
  const low = { ...item, maxPriority: 'LOW' as const };
  const medium = { ...item, id: '2', maxPriority: 'MEDIUM' as const };
  const group = { cameraId: 'c', total: 4, maxPriority: item.maxPriority,
    members: [item, medium, medium, { ...item, id: 'gone' }] };
  expect(activeMarkers([group], [low, medium])).toEqual([
    { cameraId: 'c', total: 2, maxPriority: 'MEDIUM', members: [low, medium] },
  ]);
});

test('active attention excludes closed cases and reports, deduplicates and sorts by priority then age', () => {
  const low = { ...item, id: 'low', maxPriority: 'LOW' as const };
  const older = { ...item, id: 'older', detectedAt: '2026-01-09T12:00:00Z' };
  const medium = { ...item, id: 'medium', maxPriority: 'MEDIUM' as const };
  const open = { ...item, id: 'open', type: 'INCIDENT' as const, status: 'OPEN' as const };
  const closed = { ...open, id: 'closed', status: 'RESOLVED' } as unknown as Entry;
  const discarded = { ...item, id: 'discarded', status: 'DISCARDED' } as unknown as Entry;
  expect(activeEntries([low, closed, item, medium, discarded, older, item, open]))
    .toEqual([older, item, open, medium, low]);
});
