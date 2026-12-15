import { readJson, write } from '../../shared/http/client.ts';
import type { ArchivePort, CaseHistory, CaseRow, Kind } from './archive.ts';

const path = (kind: Kind, id: string) => '/api/' + kind + '/' + encodeURIComponent(id);

export const archiveApi: ArchivePort = {
  list(collection, filters) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value?.trim()) params.set(key, key === 'from' || key === 'to' ? new Date(value).toISOString() : value.trim());
    }
    return readJson<CaseRow[]>('/api/cases/' + collection + (params.size ? '?' + params : ''));
  },
  history: (kind, id) => readJson<CaseHistory>(path(kind, id) + '/history'),
  archive: (kind, id) => write('POST', path(kind, id) + '/archive'),
};
