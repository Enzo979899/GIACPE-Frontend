export type CaseTarget = { type: 'ALERT' | 'INCIDENT'; id: string; scope: 'ACTIVE' | 'ARCHIVED' };

export function isCaseTarget(value: unknown): value is CaseTarget {
  if (!value || typeof value !== 'object') return false;
  return 'type' in value && (value.type === 'ALERT' || value.type === 'INCIDENT')
    && 'scope' in value && (value.scope === 'ACTIVE' || value.scope === 'ARCHIVED')
    && 'id' in value && typeof value.id === 'string' && !!value.id.trim();
}

export type Notice = {
  id: string;
  description: string;
  target?: CaseTarget | null;
  occurredAt: string;
  readStatus: 'PENDING' | 'READ';
};

export interface NotificationPort {
  inbox(signal: AbortSignal): Promise<Notice[]>;
  markRead(id: string): Promise<void>;
}
