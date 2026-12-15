import { readBlob, readJson, write } from '../../shared/http/client.ts';
import type { Floor, FloorPlansPort, Plan, Position } from './floorPlans.ts';

export const floorPlansApi: FloorPlansPort = {
  savePosition: (planId, target, { targetId, x, y }) =>
    write<Position>('PUT', `/api/floor-plans/${planId}/${target}/${targetId}`, { x, y }),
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
  floors: () => readJson<Floor[]>('/api/floors'),
  details: id => readJson<Plan>(`/api/floor-plans/${id}`),
  image: id => readBlob(`/api/floor-plans/${id}/image`),
};
