import { readJson, write } from '../../shared/http/client.ts';
import type { Camera, CamerasPort } from './cameras.ts';

const path = '/api/cameras';

export const camerasApi: CamerasPort = {
  list: () => readJson<Camera[]>(path),
  unassigned: () => readJson<Camera[]>(path + '?unassigned=true'),
  delete: id => write('DELETE', path + '/' + encodeURIComponent(id)),
  changeStatus: (id, status) => write<Camera>('PUT', path + '/' + encodeURIComponent(id) + '/status', { status }),
  async create(input) {
    const { id, technicalReference, status, videoReference } = await write<Camera>('POST', path, input);
    return { id, technicalReference, status, videoReference };
  },
  configureVideo: (id, videoReference) =>
    write<Camera>('PUT', path + '/' + encodeURIComponent(id) + '/video-source', { videoReference }),
  update: (id, input) => write<Camera>('PUT', path + '/' + id, input),
};
