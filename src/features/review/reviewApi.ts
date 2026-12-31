import { readJson, write } from '../../shared/http/client.ts';
import type { Alert, Detail, Incident, ReviewPort } from './review.ts';

const path = (id: string) => '/api/alerts/' + encodeURIComponent(id);

export const reviewApi: ReviewPort = {
  list: archived => readJson<Alert[]>(archived ? '/api/alerts?archived=true' : '/api/alerts'),
  detail: id => readJson<Detail>(path(id)),
  async decide(id, action, reason) {
    const result = await write<Incident>('POST', path(id) + '/' + action, { justification: reason.trim() || null });
    return action === 'confirmation' ? result : undefined;
  },
};
