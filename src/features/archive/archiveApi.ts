import { readJson, write } from '../../shared/http/client.ts';
import { incidentApi } from '../incidents/incidentApi.ts';
import { reviewApi } from '../review/reviewApi.ts';
import type { ArchivePort, CaseHistory, Kind } from './archive.ts';

const path = (kind: Kind, id: string) => '/api/' + kind + '/' + encodeURIComponent(id);

export const archiveApi: ArchivePort = {
  list: kind => kind === 'alerts' ? reviewApi.list(true) : readJson<{ id: string }[]>('/api/incidents?archived=true'),
  history: (kind, id) => readJson<CaseHistory>(path(kind, id) + '/history'),
  status: async (kind, id) => kind === 'alerts'
    ? (await reviewApi.detail(id)).alert.status
    : (await incidentApi.detail(id)).status,
  archive: (kind, id) => write('POST', path(kind, id) + '/archive'),
};
