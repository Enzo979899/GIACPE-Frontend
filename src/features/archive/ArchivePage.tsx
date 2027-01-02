import { useCallback, useEffect, useState } from 'react';
import { reportIncidentConsulted } from '../notifications/consulted.ts';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { EmptyState, MasterDetail, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import type { CaseTarget } from '../notifications/notifications.ts';
import { useRecords } from '../../shared/useRecords.ts';
import { HistoryEntries } from '../incidents/IncidentHistory.tsx';
import { IncidentDocuments } from '../incidents/IncidentDocuments.tsx';
import type { IncidentReportPort } from '../incidents/report.ts';
import { EvidencePanel } from '../evidence/EvidencePanel.tsx';
import type { EvidencePort } from '../evidence/evidence.ts';
import { priorities, types, tones, validRange } from '../operations/activeAttention.ts';
import { detectionCode, detectionLabel } from '../../shared/locale/es.ts';
import { eligible, type ArchiveFilters, type ArchivePort, type CaseRow, type Kind } from './archive.ts';

type Props = { api: ArchivePort; reports: IncidentReportPort; evidence: EvidencePort; admin: boolean; expire: () => void };
const statuses = { RESOLVED: 'Resuelta', DISCARDED: 'Descartada' };

export function ArchivePage({ central, target, ...props }: Props & { central: boolean; target?: CaseTarget }) {
  const { api, admin, expire } = props;
  const [filters, setFilters] = useState<ArchiveFilters>({});
  const [invalid, setInvalid] = useState(false);
  const [selectedKey, select] = useState<string>();
  const [pendingTarget, setPendingTarget] = useState(target);
  const [unavailable, setUnavailable] = useState(false);
  const [scope, setScope] = useState('');
  const [expanded, expand] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const load = useCallback(async () => {
    const query = central ? filters : { ...filters, type: 'INCIDENT' };
    const [archived, candidates] = await Promise.all([
      api.list('archived', query), admin ? api.list('archive-candidates', query) : [],
    ]);
    return { archived, candidates };
  }, [api, admin, central, filters]);
  const records = useRecords(load, expire);

  if (pendingTarget && records.data) {
    const match = records.data.archived.find(row => row.id === pendingTarget.id && row.type === pendingTarget.type);
    select(match && match.type + match.id);
    setUnavailable(!match);
    setPendingTarget(undefined);
  }

  async function archive(kind: Kind, id: string) {
    setArchiving(true);
    try {
      await api.archive(kind, id);
      if (scope === 'candidates') setScope('archived');
      records.reload();
    } finally {
      setArchiving(false);
    }
  }

  function applyFilters(next: ArchiveFilters) {
    if (next.detectionType) next = { ...next, detectionType: detectionCode(next.detectionType) };
    const valid = validRange(next);
    setInvalid(!valid);
    if (!valid) return;
    select(undefined);
    setUnavailable(false);
    setFilters(next);
    records.reload();
  }

  const { archived = [], candidates = [] } = records.data ?? {};
  const all = [...archived, ...candidates];
  const options = [
    { id: '', label: 'Todos', count: all.length },
    ...(admin ? [
      { id: 'archived', label: 'Archivados', count: archived.length },
      { id: 'candidates', label: 'Disponibles para archivar', count: candidates.length },
    ] : []),
    ...(central ? [
      { id: 'INCIDENT', label: 'Incidencias', count: all.filter(r => r.type === 'INCIDENT').length },
      { id: 'ALERT', label: 'Alertas', count: all.filter(r => r.type === 'ALERT').length },
    ] : []),
  ];
  const selected = all.find(row => row.type + row.id === selectedKey);
  if (selectedKey && !selected && !records.loading) select(undefined);
  function list(title: string, rows: CaseRow[], candidate = false) {
    if (scope === (candidate ? 'archived' : 'candidates')) return null;
    const visible = scope === 'ALERT' || scope === 'INCIDENT' ? rows.filter(row => row.type === scope) : rows;
    return <section>
      <h3>{title} · {visible.length}</h3>
      {!visible.length && <EmptyState>Sin casos para estos filtros.</EmptyState>}
      <ul>{visible.map(row => <li key={row.type + row.id}>
        <button type="button" className="directory-row" disabled={archiving || records.loading} data-row={row.type + row.id}
          aria-pressed={selectedKey === row.type + row.id} onClick={() => { select(row.type + row.id); setUnavailable(false); }}>
          <span>
            <strong>{types[row.type]} · {detectionLabel(row.detectionType)}</strong>
            <small>{row.id.slice(0, 8)} · {new Date(row.detectedAt).toLocaleString('es-ES')}</small>
            <span>{statuses[row.status]} · <span className={tones[row.maxPriority]}>Prioridad {priorities[row.maxPriority]}</span></span>
          </span>
          <span className="font-medium text-mint">{candidate ? 'Revisar antes de archivar' : 'Ver historial'}</span>
        </button>
      </li>)}</ul>
    </section>;
  }
  const filterLabels: Record<string, string> = { ...types, ...statuses, ...priorities };
  const applied = Object.entries(filters).filter(([, value]) => value.trim());
  return <div className="work-page space-y-4">
    <div className={selected && !records.loadError ? 'hidden space-y-3 md:block' : 'space-y-3'}>
      <WorkspaceHeader title="Archivo de casos" disabled={archiving || records.loading} refresh={records.reload}>
        <Button variant="secondary" aria-expanded={expanded} disabled={archiving} onClick={() => { expand(!expanded); setInvalid(false); }}>
          Filtros{applied.length > 0 && ' · ' + applied.length}
        </Button>
      </WorkspaceHeader>
      {central && records.data && !records.loadError &&
        <SummaryFilters label="Vistas del archivo" options={options} disabled={archiving}
          value={scope} onChange={value => { setScope(value); select(undefined); }} />}
      {!!applied.length && <div className="flex flex-wrap gap-2">
        {applied.map(([key, value]) => {
          const label = key === 'from' || key === 'to'
            ? (key === 'from' ? 'Desde ' : 'Hasta ') + value.replace('T', ' ')
            : key === 'detectionType' ? detectionLabel(value) : filterLabels[value] ?? value;
          return <button key={key} className="console-mode max-w-full flex-auto sm:flex-none" disabled={archiving}
            aria-label={'Quitar filtro: ' + label} onClick={() => applyFilters({ ...filters, [key]: '' })}>
            {label} ×
          </button>;
        })}
      </div>}
      {expanded && <form key={JSON.stringify(filters)} className="grid max-h-[35dvh] gap-3 overflow-y-auto rounded-lg border border-line bg-surface p-4 text-sm sm:grid-cols-2 lg:grid-cols-3" onSubmit={event => {
        event.preventDefault();
        applyFilters(Object.fromEntries(new FormData(event.currentTarget)) as ArchiveFilters);
      }} onReset={() => { setScope(''); applyFilters({}); }}>
        <label>Detección desde<input type="datetime-local" name="from" defaultValue={filters.from ?? ''} /></label>
        <label>Hasta (sin incluir)<input type="datetime-local" name="to" defaultValue={filters.to ?? ''} /></label>
        <label>Tipo de detección<input name="detectionType" defaultValue={filters.detectionType ? detectionLabel(filters.detectionType) : ''} placeholder="Ej. humo" /></label>
        {central && <label>Tipo de caso<select name="type" defaultValue={filters.type ?? ''}>
          <option value="">Todos</option><option value="ALERT">Alerta</option><option value="INCIDENT">Incidencia</option>
        </select></label>}
        <label>Estado<select name="status" defaultValue={filters.status ?? ''} aria-label="Estado">
          <option value="">Todos</option>{central && <option value="DISCARDED">Descartada</option>}<option value="RESOLVED">Resuelta</option>
        </select></label>
        <label>Prioridad máxima<select name="priority" defaultValue={filters.priority ?? ''}>
          <option value="">Todas</option>
          {Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <div className="facility-actions col-span-full">
          <Button type="reset" variant="secondary" disabled={archiving}>Limpiar filtros</Button>
          <Button type="submit" disabled={archiving}>Aplicar filtros</Button>
        </div>
      </form>}
      {expanded && invalid && <p role="alert">La fecha final debe ser posterior a la inicial.</p>}
    </div>
    {unavailable && <p role="status">El caso del aviso no está disponible en tu archivo.</p>}
    {records.loading && <p role="status">Consultando archivo…</p>}
    {records.loadError && <p role="alert">No se pudo consultar el archivo. <Button onClick={records.reload}>Reintentar</Button></p>}
    {records.data && !records.loadError && <MasterDetail active={selectedKey} back="Volver al listado" busy={archiving}
      close={() => select(undefined)} placeholder="Selecciona un caso para consultar su historial."
      list={<>
        {list('Casos archivados', archived)}
        {admin && list('Disponibles para archivar', candidates, true)}
      </>}>
      {selected && <CasePanel key={selectedKey} {...props} row={selected}
        kind={selected.type === 'ALERT' ? 'alerts' : 'incidents'} id={selected.id}
        canArchive={admin && !selected.archivedAt} canDelete={admin}
        archive={archive} />}
    </MasterDetail>}
  </div>;
}

function CasePanel({ api, reports, evidence, kind, canArchive, canDelete, id, row, expire, archive }: Props & {
  kind: Kind; id: string; row: CaseRow; canArchive: boolean; canDelete: boolean;
  archive: ArchivePort['archive'];
}) {
  const [tab, setTab] = useState('history');
  const load = useCallback(async () => {
    const history = await api.history(kind, id);
    const allowed = canArchive && !history.archivedAt && eligible(kind, row.status);
    return { history, allowed };
  }, [api, canArchive, id, kind, row.status]);
  const { data, loading, loadError, busy, error, notice, reload, save } = useRecords(load, expire);
  useEffect(() => {
    if (data && row.type === 'INCIDENT' && !loading && !loadError) {
      reportIncidentConsulted(id, 'ARCHIVED');
    }
  }, [data, id, row.type, loading, loadError]);

  async function confirmArchive() {
    const saved = await save(() => archive(kind, id), current => ({ ...current, allowed: false }),
      'Caso archivado correctamente.', 'El caso debe estar descartado o resuelto para poder archivarlo.');
    if (saved) reload();
  }

  return <article id="case-detail" tabIndex={-1} className="grid min-w-0 gap-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3>{types[row.type]} · {detectionLabel(row.detectionType)} · {new Date(row.detectedAt).toLocaleString('es-ES')}</h3>
      <span className={tones[row.maxPriority]}>Prioridad {priorities[row.maxPriority]}</span>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Cargando historial…</p> : loadError || !data ? <>
      <p role="alert">No se pudo consultar el caso. Comprueba el identificador y tus permisos.</p>
      <Button onClick={reload}>Reintentar consulta</Button>
    </> : <>
      <details className="text-muted">
        <summary className="cursor-pointer">Identificadores</summary>
        <p>Alerta: {data.history.alertId}</p>
        {data.history.incidentId && <p>Incidencia: {data.history.incidentId}</p>}
      </details>
      {data.history.archivedAt ? <p className="text-mint">Archivado el {new Date(data.history.archivedAt).toLocaleString('es-ES')}</p>
        : canArchive && data.allowed ? <>
          <p>El caso dejará de aparecer en las listas ordinarias. Se conservarán el historial y sus referencias.</p>
          <ArchiveButton label={'caso ' + id} disabled={busy} onConfirm={confirmArchive} />
        </> : <p>Este caso no se puede archivar.</p>}
      {kind === 'incidents' && <SummaryFilters label="Secciones del expediente" value={tab} onChange={setTab} options={[
        { id: 'history', label: 'Historial' },
        { id: 'reports', label: 'Informes' }, { id: 'media', label: 'Evidencias' },
      ]} />}
      {tab === 'history' && <HistoryEntries cameraId={data.history.cameraId} zoneId={data.history.zoneId} entries={data.history.entries} />}
      {kind === 'incidents' && tab === 'reports' && <IncidentDocuments id={id} api={reports} expire={expire} canDelete={canDelete} />}
      {kind === 'incidents' && tab === 'media' && <EvidencePanel api={evidence} source="incidents" id={id} expire={expire} canDelete={canDelete} initialOpen />}
    </>}
  </article>;
}
