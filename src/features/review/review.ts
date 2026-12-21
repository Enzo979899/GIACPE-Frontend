import type { Entry, Location } from '../operations/activeAttention.ts';

export const statuses = { PENDING: 'Pendiente', CONFIRMED: 'Confirmada', DISCARDED: 'Descartada' };
export type Alert = Location & {
  id: string;
  maxPriority: Entry['maxPriority'];
  status: keyof typeof statuses;
  detectionType: string;
  evidenceAvailable: boolean;
  aiReport: string | null;
};
export type Detail = { alert: Alert; history: { occurredAt: string; description: string }[] };
export type Incident = Pick<Entry, 'id' | 'cameraId' | 'maxPriority' | 'status'> & { alertId: string };
export type Decision = 'confirmation' | 'discard';

export interface ReviewPort {
  list(archived: boolean): Promise<Alert[]>;
  detail(id: string): Promise<Detail>;
  decide(id: string, action: Decision, reason: string): Promise<Incident | undefined>;
}

export function canDecide(alert: Alert, reason: string) {
  return alert.status === 'PENDING' && (alert.evidenceAvailable || reason.trim().length > 0);
}
