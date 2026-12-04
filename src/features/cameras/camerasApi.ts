import { readJson, write } from '../../shared/http/client.ts';
import type { Camera, CamerasPort } from './cameras.ts';

const path = '/api/cameras';

export const camerasApi: CamerasPort = {
  list: () => readJson<Camera[]>(path),
  create: (input) => write<Camera>('POST', path, input),
  update: (id, input) => write<Camera>('PUT', path + '/' + id, input),
};
