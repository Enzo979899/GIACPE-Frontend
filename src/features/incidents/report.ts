export type HumanReport = { incidentId: string; alertId: string; aiReport: string | null } & (
  | { status: 'PENDING'; content: null; authorId: null; completedAt: null }
  | { status: 'COMPLETED'; content: string; authorId: string; completedAt: string }
);

export interface IncidentReportPort {
  report(id: string): Promise<HumanReport>;
  deleteHuman(id: string): Promise<HumanReport>;
  deleteAutomatic(id: string): Promise<HumanReport>;
}

export function reportContent(draft: string) {
  return draft.includes('\0') ? '' : draft.trim();
}

export function incidentId(value: string) {
  const id = value.trim().toLowerCase();
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id) ? id : '';
}
