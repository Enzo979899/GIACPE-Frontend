import { readBlob, readJson } from '../../shared/http/client.ts';
import type { Floor, FloorPlansPort, Plan } from './floorPlans.ts';

export const floorPlansApi: FloorPlansPort = {
  floors: () => readJson<Floor[]>('/api/floors'),
  details: id => readJson<Plan>(`/api/floor-plans/${id}`),
  image: id => readBlob(`/api/floor-plans/${id}/image`),
};
