import { readJson, write } from '../../shared/http/client.ts';
import type { FieldOfficerOption, FloorAssignmentsPort } from './users.ts';

function path(officerId: string) {
  return `/api/users/${encodeURIComponent(officerId)}/floor`;
}

export const floorAssignmentsApi: FloorAssignmentsPort = {
  listOfficers() {
    return readJson<FieldOfficerOption[]>('/api/users/field-officers');
  },
  async get(officerId) {
    const { floorId } = await readJson<{ floorId: string | null }>(path(officerId));
    return floorId;
  },
  assign(officerId, floorId) {
    return write('PUT', path(officerId), { floorId });
  },
  remove(officerId) {
    return write('DELETE', path(officerId));
  },
};
