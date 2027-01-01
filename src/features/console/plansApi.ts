import { readBlob, readJson, write, writeMultipart } from '../../shared/http/client.ts';
import type { PlanSummary, PlansPort, Plan, Position } from './plans.ts';

export const plansApi: PlansPort = {
  savePosition: (planId, { targetId, x, y }) =>
    write<Position>('PUT', `/api/plans/${planId}/cameras/${targetId}`, { x, y }),
  removePosition: (planId, cameraId) => write('DELETE', `/api/plans/${planId}/cameras/${cameraId}`),
  deactivate: id => write('PUT', `/api/plans/${id}/deactivation`),
  async createCamera(id, input) {
    const { targetId, x, y } = await write<Position>('POST', `/api/plans/${id}/cameras`, input);
    return { targetId, x, y };
  },
  archived: () => readJson<PlanSummary[]>('/api/plans?archived=true'),
  restore: id => write('PUT', `/api/plans/${id}/restoration`),
  archivePlan: id => write('DELETE', `/api/plans/${id}`),
  list: activeOnly => readJson<PlanSummary[]>(activeOnly ? '/api/plans?activeOnly=true' : '/api/plans'),
  activate: id => write<PlanSummary>('PUT', `/api/plans/${id}/activation`),
  upload(name, image) {
    const data = new FormData();
    data.append('name', name);
    data.append('image', image);
    return writeMultipart<PlanSummary>('/api/plans', data);
  },
  details: id => readJson<Plan>(`/api/plans/${id}`),
  image: id => readBlob(`/api/plans/${id}/image`),
};
