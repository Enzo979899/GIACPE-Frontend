import { expect, it, vi } from 'vitest';
import { write } from './client.ts';

const { get, request } = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }));

vi.mock('axios', () => ({
  default: {
    create: () => ({ get, request, interceptors: { response: { use: vi.fn() } } }),
  },
}));

it('fetches the CSRF token and sends it with the write request', async () => {
  get.mockResolvedValue({ data: { headerName: 'X-CSRF-TOKEN', token: 'test-token' } });
  request.mockResolvedValue({ data: undefined });

  await write('POST', '/api/auth/logout');

  expect(get).toHaveBeenCalledWith('/api/auth/csrf');
  expect(request).toHaveBeenCalledWith(expect.objectContaining({
    method: 'POST',
    url: '/api/auth/logout',
    headers: { 'X-CSRF-TOKEN': 'test-token' },
  }));
});
