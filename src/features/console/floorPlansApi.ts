import { readBlob, readJson, write } from '../../shared/http/client.ts';
import type { Floor, FloorPlansPort, Plan, Position } from './floorPlans.ts';

export const floorPlansApi: FloorPlansPort = {
  savePosition: (planId, { targetId, x, y }) =>
    write<Position>('PUT', `/api/floor-plans/${planId}/cameras/${targetId}`, { x, y }),
  removePosition: (planId, cameraId) => write('DELETE', `/api/floor-plans/${planId}/cameras/${cameraId}`),
  deactivate: id => write('PUT', `/api/floors/${id}/plan/deactivation`),
  createCamera: (id, input) => write<Position>("POST", `/api/floor-plans/${id}/cameras`, input),
  archived: () => readJson<Plan["plan"][]>("/api/floor-plans?archived=true"),
  restore: id => write("PUT", `/api/floor-plans/${id}/restoration`),
  deleteFloor: id => write('DELETE', `/api/floors/${id}`),
  archivePlan: id => write('DELETE', `/api/floor-plans/${id}`),
  list: () => readJson<Plan['plan'][]>('/api/floor-plans'),
  createFloor: name => write<Floor>('POST', '/api/floors', { name }),
  upload(name, image) {
    const data = new FormData();
    data.append('name', name);
    data.append('image', image);
    return write<Plan['plan']>('POST', '/api/floor-plans', data);
  },
  publish: (floorId, planId, positionsReviewed) =>
    write<Floor>('PUT', `/api/floors/${floorId}/plan`, { planId, positionsReviewed }),
  floors: (activeOnly = false) => readJson<Floor[]>(activeOnly ? '/api/floors?activeOnly=true' : '/api/floors'),
  details: id => readJson<Plan>(`/api/floor-plans/${id}`),
  image: id => readBlob(`/api/floor-plans/${id}/image`),
};
