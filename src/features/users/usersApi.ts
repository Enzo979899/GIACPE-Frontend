import { readJson, write } from '../../shared/http/client.ts';
import type { Invitation, User, UsersPort } from './users.ts';

export const usersApi: UsersPort = {
  archive: id => write('DELETE', '/api/users/' + encodeURIComponent(id)),
  list() {
    return readJson<User[]>('/api/users');
  },
  changeAccess(id, access) {
    return write('PUT', `/api/users/${encodeURIComponent(id)}/access`, access);
  },
  preauthorize(user) {
    return write<Invitation>('POST', '/api/users/preauthorizations', user);
  },
  renew(id) {
    return write<Invitation>('POST', `/api/users/${encodeURIComponent(id)}/activation-invitation/renew`);
  },
};
