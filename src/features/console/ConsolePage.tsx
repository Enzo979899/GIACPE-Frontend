import { ReportLookup, ReportPanel } from '../incidents/ReportPanel.tsx';
import type { EvidencePort } from '../evidence/evidence.ts';
import { EvidencePanel } from '../evidence/EvidencePanel.tsx';
import { ResolutionPanel } from '../incidents/ResolutionPanel.tsx';
import { IncidentHistory } from '../incidents/IncidentHistory.tsx';
import { IncidentPanel } from '../incidents/IncidentPanel.tsx';
import type { IncidentPort } from '../incidents/incidents.ts';
import { ReviewPanel } from '../review/ReviewPanel.tsx';
import type { ReviewPort } from '../review/review.ts';
import { AttentionPanel, Overview, Detail } from '../operations/AttentionPanel.tsx';
import { useAttention } from '../operations/useAttention.ts';
import { keyOf, activeEntries, activeMarkers, states, type Item, matches, validRange, types, priorities, type AttentionPort, type Filters } from '../operations/activeAttention.ts';
import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { FloorViewer } from './FloorViewer.tsx';
import type { FloorPlansPort } from './floorPlans.ts';
import type { Camera, CamerasPort } from '../cameras/cameras.ts';
import { useFloorPlan } from './useFloorPlan.ts';

type ConsoleProps = {
  central: boolean;
  admin: boolean;
  evidence: EvidencePort;
  incidents: IncidentPort;
  review: ReviewPort;
  attention: AttentionPort;
  plans: FloorPlansPort;
  cameras: CamerasPort;
  onExpired: () => void;
};

export function ConsolePage({ evidence, incidents, review, attention, central, admin, plans, cameras, onExpired }: ConsoleProps) {
  const feed = useAttention(attention, central, onExpired);
  const load = useCallback(async () => central ? (await plans.floors(true)).filter(f => f.enabled && f.planId) : [], [central, plans]);
  const { data, loading, loadError, reload } = useRecords(load, onExpired);
  const loadCameras = useCallback(async () => central ? cameras.list() : [], [central, cameras]);
  const cameraRecords = useRecords(loadCameras, onExpired);
  const [context, setContext] = useState<{ cameraId: string; marker?: boolean }>();
  const [active, setActive] = useState<string>();
  const [filters, setFilters] = useState<Filters>({});
  const [hidePlan, setHidePlan] = useState(false);
  const [resolutionRevision, updateResolution] = useState(0);
  const [closedId, setClosedId] = useState<string>();
  const [historyRevision, updateHistory] = useState(0);
  const [managing, manage] = useState<string>();
  const [reviewing, setReviewing] = useState<{ id?: string; revision: number }>();
  const [reportId, setReportId] = useState<string>();
  const [reports, setReports] = useState(false);
  const entries = activeEntries(feed.list.data ?? []);
  const pending = feed.summary.data?.pendingReports ?? [];
  const items = reports ? pending : entries.filter(e => matches(e, filters));
  const markers = activeMarkers(feed.markers.data ?? [], entries);
  const group = context?.marker ? markers.find(m => m.cameraId === context.cameraId) : undefined;
  const members = context?.marker ? group?.members ?? [] : undefined;
  const cases = members ?? [...entries, ...pending];
  const item = cases.find(e => keyOf(e) === active);
  if (active && !item) setActive(undefined);
  const selection = item ?? context;
  const { floor, plan, pending: planPending, failed, selectFloor } = useFloorPlan(plans, data, item?.cameraId, onExpired);
  const positioned = new Set(plan?.cameras.map(position => position.targetId));
  const assigned = cameraRecords.data?.filter(camera => positioned.has(camera.id));
  const related = members ?? entries.filter(e => selection?.cameraId
    ? e.cameraId === selection.cameraId : positioned.has(e.cameraId));
  const names = {
    floors: Object.fromEntries((data ?? []).map(f => [f.id, f.name])),
    cameras: Object.fromEntries((cameraRecords.data ?? []).map(c => [c.id, c.technicalReference])),
  };
  for (const entry of entries) names.cameras[entry.cameraId] ??= entry.cameraId;

  function select(next?: typeof context) {
    setReportId(undefined);
    manage(undefined);
    setActive(undefined);
    setContext(next);
  }
  function selectCamera(camera: Camera) {
    select({ cameraId: camera.id });
  }
  function change(next: Filters, showReports = false) {
    setReports(showReports);
    setFilters(next);
    select();
  }
  function pick(next: Item, fromMarker = false) {
    if (!fromMarker) setContext(undefined);
    setHidePlan(false);
    manage(undefined);
    setActive(keyOf(next));
    setReportId('incidentId' in next ? next.incidentId : undefined);
    if ('incidentId' in next) {
      requestAnimationFrame(() => document.getElementById('human-report')?.focus());
      return;
    }
    requestAnimationFrame(() => document.getElementById('operational-detail')?.focus());
  }
  const intervention = item && 'type' in item && item.type === 'INCIDENT'
    ? [item.id, item.status, item.responsibleOfficerId].join(':') : undefined;
  const detail = item && <div tabIndex={-1} id="operational-detail">
    <Detail item={item} names={names} now={feed.list.updated ?? feed.summary.updated ?? 0} clear={() => select()} />
    {central && 'type' in item && item.type === 'INCIDENT' && (managing === item.id
      ? <IncidentPanel key={intervention} api={incidents} id={item.id} floors={names.floors} expire={onExpired} refresh={() => {
          updateResolution(value => value + 1);
          updateHistory(value => value + 1);
          feed.reload();
        }} />
      : <Button onClick={() => manage(item.id)}>Gestionar incidencia</Button>)}
    {'type' in item && item.type === 'INCIDENT' && (central || item.status === 'IN_PROGRESS') &&
      <ResolutionPanel key={'resolution-' + item.id} id={item.id} api={incidents} expire={onExpired}
        central={central} inProgress={item.status === 'IN_PROGRESS'} revision={intervention + ':' + resolutionRevision}
        refresh={closed => {
          if (closed) {
            setClosedId(item.id);
            select();
          }
          updateHistory(value => value + 1);
          feed.reload();
        }} />}
    {'type' in item && item.type === 'INCIDENT' &&
      <IncidentHistory key={'history-' + item.id} id={item.id} api={incidents} expire={onExpired} revision={intervention + ':' + historyRevision} />}
    {'type' in item && item.type === 'INCIDENT' &&
      <EvidencePanel key={'evidence-' + item.id} api={evidence} source="incidents" id={item.id} expire={onExpired} canDelete={admin} />}
    {central && 'type' in item && item.type === 'ALERT' &&
      <Button onClick={() => openReview(item.id)}>Revisar alerta</Button>}
  </div>;

  function openReview(id?: string) {
    setReviewing(previous => ({ id, revision: (previous?.revision ?? 0) + 1 }));
    requestAnimationFrame(() => document.getElementById('review')?.focus());
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {closedId && <p role="status" className="text-mint">
        Incidencia {closedId} resuelta. Informe humano pendiente.
        <Button variant="secondary" onClick={() => setClosedId(undefined)}>Entendido</Button>
      </p>}
      <Overview feed={feed} central={central} show={(next, showReports) => {
        change(next, showReports);
        document.getElementById('attention')?.focus();
      }} />
      {central && reports && <ReportLookup open={id => {
        select();
        setReportId(id);
        requestAnimationFrame(() => document.getElementById('human-report')?.focus());
      }} />}
      {central && reportId && <ReportPanel key={reportId} id={reportId} api={incidents} expire={onExpired} canDelete={admin}
        close={() => select()} refresh={() => {
          if (closedId === reportId) setClosedId(undefined);
          feed.reload();
        }} />}
      {central && (reviewing
        ? <ReviewPanel evidence={evidence} canDelete={admin} key={reviewing.revision} initial={reviewing.id} api={review} names={names}
            expire={onExpired} refresh={feed.reload} close={() => setReviewing(undefined)} />
        : <Button variant="secondary" className="self-start" onClick={() => openReview()}>Revisión de alertas</Button>)}
      {!central && detail}
      <div className="min-w-0 lg:order-last">
        <AttentionPanel feed={feed} central={central} filters={filters} change={change}
          names={names} items={items} selected={active} pick={pick} reports={reports} />
      </div>
      {central && (
        <div className="grid gap-4 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,3fr)_minmax(16rem,1.25fr)]">
          <section aria-labelledby="floor-list" className="rounded-lg border border-line bg-surface">
            <h2 id="floor-list" className="border-b border-line p-4 text-lg">Plantas activas</h2>
            {loading ? <p role="status" className="p-4">Cargando plantas…</p> : loadError ? (
              <div className="space-y-3 p-4">
                <p role="alert">No se pudieron cargar las plantas.</p>
                <Button variant="secondary" onClick={reload}>Reintentar</Button>
              </div>
            ) : !data?.length ? <p className="p-4 text-muted">No hay plantas activas.</p> : (
              <ul className="max-h-60 overflow-y-auto p-2 lg:max-h-[60vh]">
                {data.map(item => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={floor?.id === item.id}
                      onClick={() => { select(); selectFloor(item); setHidePlan(false); }}
                      className="min-h-11 w-full cursor-pointer rounded-md border border-transparent px-3 py-2 text-left hover:bg-ink aria-pressed:border-mint aria-pressed:bg-selected aria-pressed:font-semibold"
                    >
                      {item.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Button variant="secondary" className="lg:hidden" aria-expanded={!hidePlan}
            onClick={() => setHidePlan(!hidePlan)}>{hidePlan ? 'Mostrar plano' : 'Ocultar plano'}</Button>
          <div className={hidePlan ? 'hidden lg:grid' : 'grid min-w-0'}>
            <FloorViewer plan={plan} pending={planPending || loading} failed={failed}
              retry={() => floor && selectFloor(floor)} markers={markers}
              filters={validRange(filters) ? filters : {}} api={plans} onExpired={onExpired} cameras={assigned ?? []}
              cameraId={selection?.cameraId} onCamera={camera => {
                select({ cameraId: camera.id, marker: true });
                requestAnimationFrame(() => document.getElementById('camera-activity')?.focus());
              }} />
          </div>

          <section aria-label="Detalle de planta" aria-live="polite" className="space-y-4 rounded-lg border border-line bg-surface p-4 wrap-anywhere">
            {detail}
            <h2 className="text-lg">{floor ? (plan ? floor.name + ': ' + plan.plan.name : floor.name) : 'Detalle de planta'}</h2>
            {cameraRecords.loading && <p role="status">Cargando cámaras…</p>}
            {cameraRecords.loadError && (
              <>
                <p role="alert">No se pudieron cargar las cámaras.</p>
                <Button variant="secondary" onClick={cameraRecords.reload}>Reintentar</Button>
              </>
            )}
            {selection?.cameraId && <p className="text-sm text-muted">Cámara seleccionada: {names.cameras[selection.cameraId] ?? selection.cameraId}</p>}
            {plan && <h3 className="border-t border-line pt-4">Cámaras asignadas</h3>}
            {plan && assigned?.length === 0 && <p className="text-muted">Sin cámaras asignadas.</p>}
            <ul className="space-y-2">
              {assigned?.map(camera => (
                <li key={camera.id}>
                  <button type="button" aria-pressed={selection?.cameraId === camera.id}
                    onClick={() => selectCamera(camera)}
                    className="min-h-11 w-full cursor-pointer rounded-md border border-line bg-ink/50 px-3 py-2 text-left font-mono text-sm hover:bg-ink aria-pressed:border-mint aria-pressed:bg-selected">
                    {camera.technicalReference}
                  </button>
                </li>
              ))}
            </ul>
            {feed.list.data && (plan || selection?.cameraId) && (
              <section className="space-y-2 border-t border-line pt-3">
                <h3 id="camera-activity" tabIndex={-1}>{selection?.cameraId ? 'Actividad de la cámara' : 'Actividad de la planta'} ({related.length})</h3>
                {context?.marker && feed.markers.error && <p className="text-danger">{feed.markers.error}</p>}
                {context?.marker && !related.length && <p>Sin situaciones disponibles para esta cámara.</p>}
                {feed.list.error && <p className="text-danger">{feed.list.error}</p>}
                {related.length > 0 && <p>Prioridad máxima: {priorities[group?.maxPriority ?? related[0].maxPriority]}</p>}
                <div className="max-h-60 overflow-auto">
                  {related.map(e => <button key={keyOf(e)} onClick={() => pick(e, context?.marker)}
                    className="block min-h-11 w-full cursor-pointer text-left text-sm hover:bg-ink">
                    {types[e.type]} · {e.id.slice(0, 8)} · {states[e.status]} · {priorities[e.maxPriority]}
                  </button>)}
                </div>
                {selection && <Button variant="secondary" onClick={() => select()}>Limpiar selección</Button>}
              </section>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
