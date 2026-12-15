import { expect, test, vi } from 'vitest';
import { readJson, write } from '../../shared/http/client.ts';
import { notificationApi } from './notificationApi.ts';

vi.mock('../../shared/http/client.ts', () => ({ readJson: vi.fn(), write: vi.fn() }));

test('requests the session inbox with cancellation', async () => {
  const { signal } = new AbortController();
  await notificationApi.inbox(signal);
  expect(readJson).toHaveBeenCalledWith('/api/notifications', signal);
});

test('records reading through the CSRF client with a single path segment', async () => {
  await notificationApi.markRead('a/b');
  expect(write).toHaveBeenCalledWith('PUT', '/api/notifications/a%2Fb/read');
});
