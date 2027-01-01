import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { actionName, historyDetails } from './history.ts';
import type { HistoryEntry, IncidentPort } from './incidents.ts';

type Props = { id: string; api: IncidentPort; expire: () => void };
const sources = {
  DETECTION: 'Detección IA', DETECTION_COMMUNICATION: 'Comunicación IA',
  ALERT_HISTORY: 'Alerta', AUDIT: 'Operación',
};

function timestamp(value: string) {
  return <time dateTime={value}>{new Date(value).toLocaleString('es-ES')}</time>;
}

function Timeline({ id, api, expire }: Props) {
  const load = useCallback(() => api.history(id), [api, id]);
  const { data, loading, loadError, reload } = useRecords(load, expire);
  if (loading) return <p role="status">Cargando seguimiento…</p>;
  if (loadError || !data) return <>
    <p role="alert">No se pudo consultar el seguimiento.</p>
    <Button variant="secondary" onClick={reload}>Reintentar seguimiento</Button>
  </>;
  return <>
    <Button variant="secondary" onClick={reload}>Actualizar seguimiento</Button>
    <HistoryEntries cameraId={data.cameraId} zoneId={data.zoneId} entries={data.entries} />
  </>;
}

export function HistoryEntries({ entries, cameraId, zoneId }: { cameraId: string; zoneId?: string | null; entries: HistoryEntry[] }) {
  return <>
    {cameraId && <p>Cámara histórica: {cameraId}</p>}
    {zoneId && <p>Zona histórica: {zoneId}</p>}
    {!entries.length && <p>Sin eventos registrados.</p>}
    <ol className="space-y-3">
      {entries.map((entry, index) => <li key={index} className="border-l-2 border-mint pl-3">
        <p className="text-mint">{sources[entry.source]} · {actionName(entry.type)}</p>
        {entry.recovered && <strong>Evento recuperado</strong>}
        {entry.detectedAt && <p>Detección: {timestamp(entry.detectedAt)}</p>}
        {entry.receivedAt ? <p>Recepción: {timestamp(entry.receivedAt)}</p> : timestamp(entry.occurredAt)}
        {entry.actorId && <p>Usuario: {entry.actorId}</p>}
        {historyDetails(entry.details).map(line => <p key={line}>{line}</p>)}
      </li>)}
    </ol>
  </>;
}

export function IncidentHistory({ revision, ...props }: Props & { revision: string | number }) {
  const [open, setOpen] = useState(false);
  return <section aria-label="Seguimiento de incidencia" className="space-y-3 text-sm [overflow-wrap:anywhere]">
    <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? 'Ocultar seguimiento' : 'Ver seguimiento'}
    </Button>
    {open && <Timeline key={revision} {...props} />}
  </section>;
}
