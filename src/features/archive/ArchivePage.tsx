import { useCallback, useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import { HistoryEntries } from '../incidents/IncidentHistory.tsx';
import { IncidentDocuments } from '../incidents/IncidentDocuments.tsx';
import type { IncidentReportPort } from '../incidents/report.ts';
import { EvidencePanel } from '../evidence/EvidencePanel.tsx';
import type { EvidencePort } from '../evidence/evidence.ts';
import { priorities, types, tones, validRange } from '../operations/activeAttention.ts';
import { eligible, type ArchiveFilters, type ArchivePort, type CaseRow, type Kind } from './archive.ts';

type Props = { api: ArchivePort; reports: IncidentReportPort; evidence: EvidencePort; admin: boolean; expire: () => void };
const statuses = { RESOLVED: 'Resuelta', DISCARDED: 'Descartada' };

export function ArchivePage({ central, ...props }: Props & { central: boolean }) {
  const { api, admin, expire } = props;
  const [filters, setFilters] = useState<ArchiveFilters>({});
  const [invalid, setInvalid] = useState(false);
  const [selected, select] = useState<CaseRow>();
  const [archiving, setArchiving] = useState(false);
  const load = useCallback(async () => {
    const query = central ? filters : { ...filters, type: 'INCIDENT' };
    const [archived, candidates] = await Promise.all([
      api.list('archived', query), admin ? api.list('archive-candidates', query) : [],
    ]);
    return { archived, candidates };
  }, [api, admin, central, filters]);
  const records = useRecords(load, expire);

  async function archive(kind: Kind, id: string) {
    setArchiving(true);
    try {
      await api.archive(kind, id);
      records.reload();
    } finally {
      setArchiving(false);
    }
  }

  function applyFilters(next: ArchiveFilters) {
    const valid = validRange(next);
    setInvalid(!valid);
    if (!valid) return;
    select(undefined);
    setFilters(next);
    records.reload();
  }

  function list(title: string, rows: CaseRow[], candidate = false) {
    return <section className="min-w-0 space-y-3">
      <h3>{title} · {rows.length}</h3>
      {!rows.length && <p className="text-muted">Sin casos para estos filtros.</p>}
      <ul className="facility-list">
        {rows.map(row => <li key={row.type + row.id}>
          <button type="button" disabled={archiving}
            className="flex w-full flex-wrap items-center justify-between gap-3 text-left enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
            onClick={() => {
              select(row);
              requestAnimationFrame(() => document.getElementById('case-detail')?.focus());
            }}>
            <span className="grid gap-1">
              <strong>{types[row.type]} · {row.detectionType}</strong>
              <span>{statuses[row.status]} · <span className={tones[row.maxPriority]}>Prioridad {priorities[row.maxPriority]}</span></span>
              <time className="text-sm text-muted" dateTime={row.detectedAt}>{new Date(row.detectedAt).toLocaleString('es-ES')}</time>
            </span>
            <span className={'rounded-md border px-3 py-2 text-sm font-semibold ' + (candidate
              ? 'border-mint bg-mint text-ink' : 'border-control text-mint')}>
              {candidate ? 'Revisar antes de archivar' : 'Ver historial'}
            </span>
          </button>
        </li>)}
      </ul>
    </section>;
  }

  return <Panel>
    <h2>Archivo de casos</h2>
    <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={event => {
      event.preventDefault();
      applyFilters(Object.fromEntries(new FormData(event.currentTarget)) as ArchiveFilters);
    }} onReset={() => applyFilters({})}>
      <label>Detección desde<input type="datetime-local" name="from" /></label>
      <label>Hasta (sin incluir)<input type="datetime-local" name="to" /></label>
      <label>Tipo de detección<input name="detectionType" placeholder="Ej. SMOKE" /></label>
      {central && <label>Tipo de caso<select name="type">
        <option value="">Todos</option><option value="ALERT">Alerta</option><option value="INCIDENT">Incidencia</option>
      </select></label>}
      <label>Estado<select name="status" aria-label="Estado">
        <option value="">Todos</option>{central && <option value="DISCARDED">Descartada</option>}<option value="RESOLVED">Resuelta</option>
      </select></label>
      <label>Prioridad máxima<select name="priority">
        <option value="">Todas</option>
        {Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <div className="facility-actions col-span-full">
        <Button type="reset" variant="secondary" disabled={archiving}>Limpiar filtros</Button>
        <Button type="submit" disabled={archiving}>Aplicar filtros</Button>
      </div>
    </form>
    {invalid && <p role="alert">La fecha final debe ser posterior a la inicial.</p>}
    {selected && <CasePanel key={selected.type + selected.id} {...props} row={selected}
      kind={selected.type === 'ALERT' ? 'alerts' : 'incidents'} id={selected.id}
      canArchive={admin && !selected.archivedAt} canDelete={admin}
      archive={archive} close={() => select(undefined)} />}
    {records.loading ? <p role="status">Consultando archivo…</p> : records.loadError || !records.data ?
      <p role="alert">No se pudo consultar el archivo. <Button onClick={records.reload}>Reintentar</Button></p> :
      <div className={admin ? 'grid gap-6 lg:grid-cols-2' : ''}>
        {list('Casos archivados', records.data.archived)}
        {admin && list('Disponibles para archivar', records.data.candidates, true)}
      </div>}
  </Panel>;
}

function CasePanel({ api, reports, evidence, kind, canArchive, canDelete, id, row, expire, archive, close }: Props & {
  kind: Kind; id: string; row: CaseRow; canArchive: boolean; canDelete: boolean;
  archive: ArchivePort['archive']; close: () => void;
}) {
  const load = useCallback(async () => {
    const history = await api.history(kind, id);
    const allowed = canArchive && !history.archivedAt && eligible(kind, row.status);
    return { history, allowed };
  }, [api, canArchive, id, kind, row.status]);
  const { data, loading, loadError, busy, error, notice, reload, save } = useRecords(load, expire);

  async function confirmArchive() {
    const saved = await save(() => archive(kind, id), current => ({ ...current, allowed: false }),
      'Caso archivado correctamente.', 'El caso debe estar descartado o resuelto para poder archivarlo.');
    if (saved) reload();
  }

  return <article id="case-detail" tabIndex={-1} className="grid gap-3 rounded-md border border-line bg-ink p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3>{types[row.type]} · {row.detectionType} · {new Date(row.detectedAt).toLocaleString('es-ES')}</h3>
      <Button variant="secondary" disabled={busy} onClick={close}>Cerrar detalle</Button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Cargando historial…</p> : loadError || !data ? <>
      <p role="alert">No se pudo consultar el caso. Comprueba el identificador y tus permisos.</p>
      <Button onClick={reload}>Reintentar consulta</Button>
    </> : <>
      <p>Alerta: {data.history.alertId}</p>
      {data.history.incidentId && <p>Incidencia: {data.history.incidentId}</p>}
      {data.history.archivedAt ? <p className="text-mint">Archivado el {new Date(data.history.archivedAt).toLocaleString('es-ES')}</p>
        : data.allowed ? <>
          <p>El caso dejará de aparecer en las listas ordinarias. Se conservarán el historial y sus referencias.</p>
          <Button className="justify-self-end" disabled={busy} onClick={confirmArchive}>Confirmar archivo</Button>
        </> : <p>Este caso no se puede archivar.</p>}
      <HistoryEntries zoneId={data.history.zoneId} entries={data.history.entries} />
      {kind === 'incidents' && <>
        <IncidentDocuments id={id} api={reports} expire={expire} canDelete={canDelete} />
        <EvidencePanel api={evidence} source="incidents" id={id} expire={expire} canDelete={canDelete} />
      </>}
    </>}
  </article>;
}
