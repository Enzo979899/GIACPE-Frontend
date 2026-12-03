import { readJson, write } from '../../shared/http/client.ts';
import type { Zone, ZonesPort } from './zones.ts';

const path = '/api/zones';

export const zonesApi: ZonesPort = {
  list: () => readJson<Zone[]>(path),
  create: (name) => write<Zone>('POST', path, { name }),
  rename: (id, name) => write<Zone>('PUT', path + '/' + id, { name }),
  deactivate: (id) => write('PUT', path + '/' + id + '/deactivation'),
};
