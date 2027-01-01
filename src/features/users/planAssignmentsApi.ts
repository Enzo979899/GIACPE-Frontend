import { readJson, write } from '../../shared/http/client.ts';
import type { FieldOfficerOption, PlanAssignmentsPort } from './users.ts';

function path(officerId: string) {
  return `/api/users/${encodeURIComponent(officerId)}/plan`;
}

export const planAssignmentsApi: PlanAssignmentsPort = {
  listOfficers() {
    return readJson<FieldOfficerOption[]>('/api/users/field-officers');
  },
  async get(officerId) {
    const { planId } = await readJson<{ planId: string | null }>(path(officerId));
    return planId;
  },
  assign(officerId, planId) {
    return write('PUT', path(officerId), { planId });
  },
  remove(officerId) {
    return write('DELETE', path(officerId));
  },
};
