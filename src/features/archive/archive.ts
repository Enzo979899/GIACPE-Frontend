import type { HistoryEntry } from '../incidents/incidents.ts';

export type Kind = 'incidents' | 'alerts';
export type CaseHistory = {
  cameraId: string;
  zoneId?: string | null;
  alertId: string;
  incidentId: string | null;
  archivedAt: string | null;
  entries: HistoryEntry[];
};

export type CaseRow = {
  id: string; type: 'ALERT' | 'INCIDENT'; status: 'DISCARDED' | 'RESOLVED';
  detectedAt: string; detectionType: string; maxPriority: 'LOW' | 'MEDIUM' | 'HIGH';
  archivedAt: string | null;
};
export type ArchiveFilters = Partial<Record<'type' | 'status' | 'priority' | 'detectionType' | 'from' | 'to', string>>;

export interface ArchivePort {
  list(collection: 'archived' | 'archive-candidates', filters: ArchiveFilters): Promise<CaseRow[]>;
  history(kind: Kind, id: string): Promise<CaseHistory>;
  archive(kind: Kind, id: string): Promise<void>;
}

export function eligible(kind: Kind, status: string) {
  return kind === 'alerts' ? status === 'DISCARDED' : status === 'RESOLVED';
}
