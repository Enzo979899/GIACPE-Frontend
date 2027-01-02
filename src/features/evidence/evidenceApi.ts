import { readBlob, readJson, write } from '../../shared/http/client.ts';
import type { EvidencePort, Source } from './evidence.ts';

const path = (source: Source, id: string) => '/api/' + source + '/' + encodeURIComponent(id) + '/evidence';

export const evidenceApi: EvidencePort = {
  list: (source, id, signal) => readJson(path(source, id), signal),
  content: (source, id, evidenceId, signal) =>
    readBlob(path(source, id) + '/' + encodeURIComponent(evidenceId) + '/content', signal),
  delete: (source, id, evidenceId, reason) => source === 'alerts'
    ? write('POST', path(source, id) + '/' + encodeURIComponent(evidenceId) + '/suppression', { reason })
    : write('DELETE', path(source, id) + '/' + encodeURIComponent(evidenceId)),
};
