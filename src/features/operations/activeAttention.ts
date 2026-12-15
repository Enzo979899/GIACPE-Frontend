export const types = { ALERT: 'Alerta', INCIDENT: 'Incidencia' };
export const states = { PENDING: 'Pendiente', OPEN: 'Abierta', IN_PROGRESS: 'En curso' };
export const priorities = { HIGH: 'Alta', MEDIUM: 'Media', LOW: 'Baja' };
export const tones = { HIGH: 'text-[#ff777d]', MEDIUM: 'text-[#f4bf68]', LOW: 'text-sky-300' };

export type Location = { cameraId: string; zoneId: string | null; detectedAt: string };
export type Entry = Location & {
  id: string;
  type: keyof typeof types;
  status: keyof typeof states;
  maxPriority: keyof typeof priorities;
  responsibleOfficerId: string | null;
};
export type Report = Location & { incidentId: string; alertId: string };
export type Summary = {
  pendingAlerts: number;
  activeIncidents: number;
  pendingHumanReports: number;
  pendingReports: Report[];
};
export type MarkerGroup = {
  cameraId: string;
  total: number;
  maxPriority: Entry['maxPriority'];
  members: Entry[];
};

export interface AttentionPort {
  list(signal: AbortSignal): Promise<Entry[]>;
  summary(signal: AbortSignal): Promise<Summary>;
  markers(signal: AbortSignal): Promise<MarkerGroup[]>;
}

export type Filters = Partial<Record<'type' | 'status' | 'priority' | 'zoneId' | 'cameraId' | 'from' | 'to', string>>;

export function validRange({ from, to }: Filters) {
  return !from || !to || Date.parse(from) < Date.parse(to);
}

export function matches(item: Entry, f: Filters) {
  const time = Date.parse(item.detectedAt);
  return (!f.type || item.type === f.type)
    && (!f.status || item.status === f.status)
    && (!f.priority || item.maxPriority === f.priority)
    && (!f.zoneId || item.zoneId === f.zoneId)
    && (!f.cameraId || item.cameraId === f.cameraId)
    && (!f.from || time >= Date.parse(f.from))
    && (!f.to || time < Date.parse(f.to));
}

export function elapsed(date: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(date)) / 60000));
  if (!Number.isFinite(minutes)) return 'Fecha desconocida';
  return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h ' + minutes % 60 + ' min';
}

export type Item = Entry | Report;
export function keyOf(item: Item) {
  return 'id' in item ? item.type + item.id : 'report' + item.incidentId;
}

export function activeEntries(entries: Entry[]): Entry[] {
  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  const unique = new Map<string, Entry>();
  for (const entry of entries) {
    if (entry.type === 'ALERT' ? entry.status !== 'PENDING'
      : entry.type !== 'INCIDENT' || !['OPEN', 'IN_PROGRESS'].includes(entry.status)) continue;
    if (!unique.has(keyOf(entry))) unique.set(keyOf(entry), entry);
  }
  return [...unique.values()].sort((a, b) => rank[a.maxPriority] - rank[b.maxPriority]
    || Date.parse(a.detectedAt) - Date.parse(b.detectedAt) || keyOf(a).localeCompare(keyOf(b)));
}

export function activeMarkers(groups: MarkerGroup[], entries: Entry[]): MarkerGroup[] {
  const allowed = new Map(groups.map(({ cameraId, members }) => [
    cameraId, new Set(members.filter(member => member.cameraId === cameraId).map(keyOf)),
  ]));
  const result = new Map<string, MarkerGroup>();
  for (const entry of entries) {
    const { cameraId, maxPriority } = entry;
    if (!allowed.get(cameraId)?.delete(keyOf(entry))) continue;
    const group = result.get(cameraId);
    if (!group) {
      result.set(cameraId, { cameraId, members: [entry], total: 1, maxPriority });
      continue;
    }
    group.members.push(entry);
    group.total = group.members.length;
    if (group.maxPriority === 'LOW' || maxPriority === 'HIGH') group.maxPriority = maxPriority;
  }
  return [...result.values()];
}
