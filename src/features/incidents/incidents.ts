import type { HumanReport, IncidentReportPort } from './report.ts';
import type { Resolution } from './resolution.ts';
import type { Entry } from '../operations/activeAttention.ts';
import type { FieldOfficerOption } from '../users/users.ts';

export type Incident = Pick<Entry, 'id' | 'responsibleOfficerId'> & {
  alertId: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  aiReport: string | null;
};

export type Change = { action: 'activate' } | { action: 'remove' }
  | { action: 'assign' | 'reassign'; officerId: string };

export type HistoryEntry = {
  source: 'DETECTION' | 'DETECTION_COMMUNICATION' | 'ALERT_HISTORY' | 'AUDIT';
  type: string;
  occurredAt: string;
  detectedAt: string | null;
  receivedAt: string | null;
  recovered: boolean | null;
  actorId: string | null;
  details: Record<string, unknown>;
};

export interface IncidentPort extends IncidentReportPort {
  completeReport(id: string, content: string): Promise<HumanReport>;
  resolve(id: string, command: Resolution): Promise<void>;
  history(id: string): Promise<{ cameraId: string; zoneId?: string | null; entries: HistoryEntry[] }>;
  detail(id: string): Promise<Incident>;
  officers(): Promise<FieldOfficerOption[]>;
  change(id: string, change: Change): Promise<Incident>;
}

export function allowed(item: Incident, change: Change) {
  if (change.action === 'activate') return item.status === 'OPEN';
  if (item.status !== 'OPEN' && item.status !== 'IN_PROGRESS') return false;
  const current = item.responsibleOfficerId;
  if (change.action === 'remove') return Boolean(current);
  return Boolean(change.officerId) && change.officerId !== current
    && (change.action === 'assign' ? !current : Boolean(current));
}
