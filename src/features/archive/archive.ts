import type { HistoryEntry } from '../incidents/incidents.ts';

export type Kind = 'incidents' | 'alerts';
export type CaseHistory = {
  alertId: string;
  incidentId: string | null;
  archivedAt: string | null;
  entries: HistoryEntry[];
};

export interface ArchivePort {
  list(kind: Kind): Promise<{ id: string }[]>;
  history(kind: Kind, id: string): Promise<CaseHistory>;
  status(kind: Kind, id: string): Promise<string>;
  archive(kind: Kind, id: string): Promise<void>;
}

export function eligible(kind: Kind, status: string) {
  return kind === 'alerts' ? status === 'DISCARDED' : status === 'RESOLVED';
}
