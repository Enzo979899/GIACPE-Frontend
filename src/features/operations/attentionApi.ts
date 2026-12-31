import { readJson } from '../../shared/http/client.ts';
import type { AttentionPort, Entry, MarkerGroup, Summary } from './activeAttention.ts';

export const attentionApi: AttentionPort = {
  list: signal => readJson<Entry[]>('/api/dashboard/active-attention', signal),
  summary: signal => readJson<Summary>('/api/dashboard/summary', signal),
  markers: signal => readJson<MarkerGroup[]>('/api/map/markers', signal),
};
