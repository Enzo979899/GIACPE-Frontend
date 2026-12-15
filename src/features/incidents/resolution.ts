import type { HistoryEntry } from './incidents.ts';

export type Resolution =
  | { action: 'submit'; description: string; reason: string }
  | { action: 'approval'; requestId: string }
  | { action: 'rejection'; requestId: string; reason: string }
  | { action: 'exceptional'; reason: string };

export function pendingRequest(entries: Pick<HistoryEntry, 'type' | 'details'>[]) {
  let pending: { id: string; description: string; reason: string } | undefined;
  for (const { type, details } of entries) {
    const id = details.resolutionRequestId;
    if (typeof id !== 'string' || !id) continue;
    if (type === 'RESOLUTION_REQUEST_SUBMITTED') {
      pending = { id, description: String(details.description ?? ''), reason: String(details.reason ?? '') };
    } else if (pending?.id === id && ['RESOLUTION_REQUEST_APPROVED', 'RESOLUTION_REQUEST_REJECTED',
      'RESOLUTION_REQUEST_CANCELLED'].includes(type)) {
      pending = undefined;
    }
  }
  return pending;
}
