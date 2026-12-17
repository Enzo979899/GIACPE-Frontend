import { readJson, write } from '../../shared/http/client.ts';
import type { Camera, CamerasPort } from './cameras.ts';

const path = '/api/cameras';

export const camerasApi: CamerasPort = {
  list: () => readJson<Camera[]>(path),
  delete: id => write("DELETE", path + "/" + encodeURIComponent(id) + "?permanent=true"),
  archive: id => write('DELETE', path + '/' + encodeURIComponent(id)),
  changeStatus: (id, status) => write<Camera>('PUT', path + '/' + encodeURIComponent(id) + '/status', { status }),
  create: (input) => write<Camera>('POST', path, input),
  configureVideo: (id, videoReference) =>
    write<Camera>('PUT', path + '/' + encodeURIComponent(id) + '/video-source', { videoReference }),
  update: (id, input) => write<Camera>('PUT', path + '/' + id, input),
};
