import { expect, test, vi } from 'vitest';
import { evidenceApi } from './evidenceApi.ts';

const { write } = vi.hoisted(() => ({ write: vi.fn() }));

vi.mock('../../shared/http/client.ts', () => ({
  readBlob: vi.fn(),
  readJson: vi.fn(),
  write,
}));

test('suppresses alert evidence with the required reason', async () => {
  write.mockResolvedValue(undefined);

  await evidenceApi.delete('alerts', 'alert/1', 'evidence/2', 'Contenido no pertinente');

  expect(write).toHaveBeenCalledWith(
    'POST',
    '/api/alerts/alert%2F1/evidence/evidence%2F2/suppression',
    { reason: 'Contenido no pertinente' },
  );
});

test('deletes incident evidence using the existing endpoint', async () => {
  write.mockResolvedValue(undefined);

  await evidenceApi.delete('incidents', 'case/1', 'evidence/2');

  expect(write).toHaveBeenCalledWith('DELETE', '/api/incidents/case%2F1/evidence/evidence%2F2');
});
