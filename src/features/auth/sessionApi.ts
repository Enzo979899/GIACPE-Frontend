import { HttpError } from '../../shared/errors.ts';
import { readJson, write } from '../../shared/http/client.ts';
import type { Session, SessionPort } from './session.ts';

export const sessionApi: SessionPort = {
  async current() {
    try {
      return await readJson<Session>('/api/auth/me');
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) return null;
      throw error;
    }
  },
  signIn(credentials) {
    return write('POST', '/api/auth/login', credentials);
  },
  signOut() {
    return write('POST', '/api/auth/logout');
  },
};
