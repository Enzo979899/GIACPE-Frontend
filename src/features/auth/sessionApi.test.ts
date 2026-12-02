import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../shared/errors.ts';
import { readJson, write } from '../../shared/http/client.ts';
import { sessionApi } from './sessionApi.ts';

vi.mock('../../shared/http/client.ts');

beforeEach(() => {
  vi.resetAllMocks();
});

describe('Session API', () => {
  it('returns the authenticated account', async () => {
    const account = { email: 'admin@example.test', roles: ['ROLE_GLOBAL_ADMIN'] };
    vi.mocked(readJson).mockResolvedValue(account);

    await expect(sessionApi.current()).resolves.toEqual(account);
    expect(readJson).toHaveBeenCalledWith('/api/auth/me');
  });

  it('returns null when the API responds with 401', async () => {
    vi.mocked(readJson).mockRejectedValue(new HttpError(401));

    await expect(sessionApi.current()).resolves.toBeNull();
  });

  it('propagates server errors', async () => {
    vi.mocked(readJson).mockRejectedValue(new HttpError(500));

    await expect(sessionApi.current()).rejects.toMatchObject({ status: 500 });
  });

  it('sends credentials when signing in', async () => {
    const credentials = { email: 'admin@example.test', password: 'test-password' };

    await sessionApi.signIn(credentials);

    expect(write).toHaveBeenCalledWith('POST', '/api/auth/login', credentials);
  });
});
