import { readJson, write } from '../../shared/http/client.ts';
import type { FieldOfficerOption, PrimaryZonesPort } from './users.ts';

function path(officerId: string) {
  return `/api/users/${encodeURIComponent(officerId)}/primary-zone`;
}

export const primaryZonesApi: PrimaryZonesPort = {
  listOfficers() {
    return readJson<FieldOfficerOption[]>('/api/users/field-officers');
  },
  async get(officerId) {
    const { zoneId } = await readJson<{ zoneId: string | null }>(path(officerId));
    return zoneId;
  },
  assign(officerId, zoneId) {
    return write('PUT', path(officerId), { zoneId });
  },
  remove(officerId) {
    return write('DELETE', path(officerId));
  },
};
