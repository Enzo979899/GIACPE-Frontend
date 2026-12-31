import type { CaseTarget } from '../notifications/notifications.ts';
import { useCallback, useEffect, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { AiReport } from '../../shared/ui/AiReport.tsx';
import type { Camera, CamerasPort } from '../cameras/cameras.ts';
import type { EvidencePort } from '../evidence/evidence.ts';
import { EvidencePanel } from '../evidence/EvidencePanel.tsx';
import { ReportLookup, ReportPanel } from '../incidents/ReportPanel.tsx';
import { ResolutionPanel } from '../incidents/ResolutionPanel.tsx';
import { IncidentHistory } from '../incidents/IncidentHistory.tsx';
import { IncidentPanel } from '../incidents/IncidentPanel.tsx';
import type { IncidentPort } from '../incidents/incidents.ts';
import { ReviewPanel } from '../review/ReviewPanel.tsx';
import type { ReviewPort } from '../review/review.ts';
import { AttentionPanel, CaseList, Overview, Detail } from '../operations/AttentionPanel.tsx';
import { useAttention } from '../operations/useAttention.ts';
import { keyOf, activeEntries, activeMarkers, matches, validRange, type Item, type AttentionPort, type Filters } from '../operations/activeAttention.ts';
import { PlanViewer } from './PlanViewer.tsx';
import type { PlansPort } from './plans.ts';
import { usePlan } from './usePlan.ts';

type ConsoleProps = {
  target?: CaseTarget;
  central: boolean;
  admin: boolean;
  evidence: EvidencePort;
  incidents: IncidentPort;
  review: ReviewPort;
  attention: AttentionPort;
  plans: PlansPort;
  cameras: CamerasPort;
  onExpired: () => void;
};

type Area = { kind: 'area'; cameraId?: string; marker?: boolean };
type CaseView = { kind: 'case'; key: string; origin?: Area; action?: 'manage' | 'resolve' };
type View =
  | { kind: 'activity' }
  | { kind: 'plan'; cameraId?: string; origin?: CaseView }
  | Area
  | CaseView
  | { kind: 'review'; id?: string; origin?: CaseView }
  | { kind: 'reports' }
  | { kind: 'report'; id: string };

function focus(selector: string, fallback = '#attention') {
  const origin = document.activeElement;
  requestAnimationFrame(() => {
    // Don't steal focus if the operator has already moved to another control.
    if (document.activeElement !== origin && document.activeElement !== document.body) return;
    const target = document.querySelector<HTMLElement>(selector) ?? document.querySelector<HTMLElement>(fallback);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  });
}

function row(key: string, area?: Area) {
  return (area ? '#area' : '#attention') + ' [data-case="' + CSS.escape(key) + '"]';
}

export function ConsolePage({ target: noticeTarget, evidence, incidents, review, attention, central, admin, plans, cameras, onExpired }: ConsoleProps) {
  const feed = useAttention(attention, central, onExpired);
  const load = useCallback(async () => central ? (await plans.list(true)).filter(p => p.enabled) : [], [central, plans]);
  const publishedPlans = useRecords(load, onExpired);
  const loadCameras = useCallback(async () => central ? cameras.list() : [], [central, cameras]);
  const cameraRecords = useRecords(loadCameras, onExpired);
  const [view, setView] = useState<View>({ kind: 'activity' });
  const [filters, setFilters] = useState<Filters>({});
  const [closedId, setClosedId] = useState<string>();
  const [historyRevision, updateHistory] = useState(0);

  const entries = activeEntries(feed.list.data ?? []);
  const [pendingTarget, setPendingTarget] = useState(noticeTarget);
  const [unavailable, setUnavailable] = useState(false);
  if (pendingTarget && feed.list.data) {
    const match = entries.find(e => e.id === pendingTarget.id && e.type === pendingTarget.type);
    setPendingTarget(undefined);
    if (match) setView({ kind: 'case', key: keyOf(match) });
    else setUnavailable(true);
  }
  useEffect(() => {
    if (noticeTarget && !pendingTarget) focus('#operational-detail');
  }, [noticeTarget, pendingTarget]);
  const markers = activeMarkers(feed.markers.data ?? [], entries);
  const reports = view.kind === 'reports' || view.kind === 'report';
  const items = reports ? feed.summary.data?.pendingReports ?? [] : entries.filter(e => matches(e, filters));
  const selected = view.kind === 'case' ? view : view.kind === 'review' || view.kind === 'plan' ? view.origin : undefined;
  const area = view.kind === 'area' ? view : selected?.origin;
  const target = view.kind === 'plan' ? view.cameraId : area?.cameraId;
  const { summary, plan, pending, failed, selectPlan } = usePlan(plans, publishedPlans.data, target, onExpired);
  const positioned = new Set(plan?.cameras.map(position => position.targetId));
  const assigned = cameraRecords.data?.filter(camera => positioned.has(camera.id)) ?? [];
  const planEntries = entries.filter(e => positioned.has(e.cameraId));
  const related = area?.marker ? markers.find(m => m.cameraId === area.cameraId)?.members ?? []
    : area?.cameraId ? entries.filter(e => e.cameraId === area.cameraId) : planEntries;
  const item = (area ? related : entries).find(e => keyOf(e) === selected?.key);
  // Only active cases depend on the live list. A saved report or review must keep its receipt.
  if (view.kind === 'case' && !item) setView(view.origin ?? { kind: 'activity' });

  const names = {
    cameras: Object.fromEntries((cameraRecords.data ?? []).map(c => [c.id, c.technicalReference])),
  };
  for (const entry of entries) names.cameras[entry.cameraId] ??= entry.cameraId;

  function navigate(kind: 'activity' | 'plan' | 'reports') {
    setView({ kind });
    focus(kind === 'plan' ? '#plan' : '#attention');
  }

  function showArea(camera?: Camera, marker = false) {
    setView({ kind: 'area', cameraId: camera?.id, marker });
    focus('#camera-activity');
  }

  function showReport(id: string) {
    setView({ kind: 'report', id });
    focus('#human-report');
  }

  function pick(next: Item, origin?: Area) {
    if ('incidentId' in next) return showReport(next.incidentId);
    if (view.kind === 'case' && view.key === keyOf(next) && view.origin === origin) {
      focus('#operational-detail');
      return;
    }
    setView({ kind: 'case', key: keyOf(next), origin });
    focus('#operational-detail');
  }

  const section = reports ? 'reports' : view.kind === 'plan' || area ? 'plan' : 'activity';
  const showQueue = view.kind === 'activity' || view.kind === 'reports';
  const showPlan = view.kind === 'activity' || view.kind === 'plan';
  const now = feed.list.updated ?? 0;
  const intervention = [item?.id, item?.status, item?.responsibleOfficerId].join(':');
  function refreshIncident() {
    updateHistory(value => value + 1);
    feed.reload();
  }

  function refreshConsole() {
    feed.reload();
    if (central) {
      publishedPlans.reload();
      cameraRecords.reload();
    }
  }

  return <div className="work-page min-w-0 space-y-3">
    <Overview feed={{ ...feed, reload: refreshConsole }} central={central} entries={entries} filters={filters} section={section} showShortcuts={view.kind === 'activity'} navigate={navigate}
      shortcut={next => { setFilters(next); navigate('activity'); }}
      review={() => { setView({ kind: 'review' }); focus('#review'); }} />
    {unavailable && <p role="status">El caso del aviso ya no está disponible en tu actividad.{' '}
      <Button variant="secondary" onClick={() => setUnavailable(false)}>Entendido</Button></p>}
    {closedId && !(view.kind === 'report' && view.id === closedId) && <div role="status" className="flex flex-wrap items-center gap-3 text-mint">
      Incidencia {closedId.slice(0, 8)} resuelta. Informe humano pendiente.
      {central && <Button onClick={() => showReport(closedId)}>Redactar informe</Button>}
      <Button variant="secondary" onClick={() => setClosedId(undefined)}>Entendido</Button>
    </div>}

    <div className={'work-grid console-grid grid min-w-0 items-start gap-4 ' + (central ? 'md:grid-cols-[minmax(19rem,36%)_minmax(0,1fr)]' : 'mx-auto w-full max-w-3xl')}>
      <div className={'min-w-0 ' + (showQueue ? '' : central ? 'hidden md:block' : 'hidden')}>
        <AttentionPanel feed={feed} central={central} filters={reports ? {} : filters} change={setFilters}
          names={names} items={items} selected={view.kind === 'report' ? 'report' + view.id : selected?.key}
          pick={pick} reports={reports} />
      </div>

      {central && <div className={!showPlan ? 'hidden' : view.kind === 'plan' ? 'min-w-0' : 'hidden min-w-0 md:block'}>
        {view.kind === 'plan' && selected && item && <button className="console-back mb-2" onClick={() => {
          setView(selected);
          focus('#locate-case');
        }}>← Volver al caso · {item.id.slice(0, 8)}</button>}
        <PlanViewer plan={plan} pending={pending} failed={failed} retry={() => summary && selectPlan(summary)}
          markers={markers} filters={validRange(filters) ? filters : {}} api={plans} onExpired={onExpired}
          cameras={assigned} cameraId={target} onCamera={showArea} summary={summary} publishedPlans={publishedPlans}
          cameraRecords={cameraRecords} activity={planEntries.length} showActivity={() => showArea()}
          selectPlan={next => { setView({ kind: 'plan' }); selectPlan(next); }} />
      </div>}

      {central && view.kind === 'area' && <section id="area" aria-labelledby="camera-activity" className="min-w-0 rounded-lg border border-line bg-surface">
        <header className="space-y-2 border-b border-line px-4 py-3">
          <button className="console-back" onClick={() => {
            setView({ kind: 'plan', cameraId: view.cameraId });
            focus(view.marker ? '.plan-grid button[aria-pressed="true"]' : view.cameraId ? '#camera-select' : '#plan-activity', '#plan');
          }}>← Volver al plano</button>
          <h2 id="camera-activity" tabIndex={-1} className="text-lg">
            {view.cameraId ? 'Actividad de la cámara' : 'Actividad del plano'} ({related.length})
          </h2>
          <p className="text-sm text-muted">{view.cameraId && (names.cameras[view.cameraId] ?? view.cameraId) + ' · '}{summary?.name}</p>
        </header>
        {view.marker && feed.markers.error && <p className="p-4 text-danger">{feed.markers.error}</p>}
        {!related.length && <p className="p-4 text-muted">Sin situaciones disponibles.</p>}
        <CaseList items={related} names={names} now={now} central filters={validRange(filters) ? filters : {}}
          pick={next => pick(next, view)} />
      </section>}

      {view.kind === 'case' && item && <div key={view.key} id="operational-detail" tabIndex={-1}
        className="min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4 wrap-anywhere">
        <button className="console-back" onClick={() => {
          if (view.action) {
            setView({ ...view, action: undefined });
            focus(view.action === 'manage' ? '#manage' : '#resolve');
          } else {
            setView(view.origin ?? { kind: 'activity' });
            focus(row(view.key, view.origin), view.origin ? '#camera-activity' : '#attention');
          }
        }}>← {view.action ? 'Volver al detalle' : view.origin ? view.origin.cameraId ? 'Volver a la cámara' : 'Volver al plano' : 'Volver al listado'}</button>
        <Detail item={item} names={names} now={now} planName={positioned.has(item.cameraId) ? summary?.name : undefined}
          locate={central && !view.action && publishedPlans.data?.length ? () => {
            setView({ kind: 'plan', cameraId: item.cameraId, origin: view });
            focus('#plan');
          } : undefined} />
        {view.action !== 'manage' && <AiReport report={item.aiReport} collapsible />}
        {central && item.type === 'ALERT' && <Button id="review-case" onClick={() => {
          setView({ kind: 'review', id: item.id, origin: view });
          focus('#review');
        }}>Revisar alerta</Button>}
        {item.type === 'INCIDENT' && <>
          {central && (view.action === 'manage'
            ? <IncidentPanel key={intervention} api={incidents} id={item.id} plans={plans}
                initialReport={item.aiReport} expire={onExpired} refresh={refreshIncident} />
            : <Button id="manage" onClick={() => {
              setView({ ...view, action: 'manage' });
              focus('#management');
            }}>Gestionar incidencia</Button>)}
          {(central || item.status === 'IN_PROGRESS') && <ResolutionPanel id={item.id} api={incidents} expire={onExpired}
            central={central} inProgress={item.status === 'IN_PROGRESS'} revision={intervention}
            open={view.action === 'resolve'} toggle={open => setView({ ...view, action: open ? 'resolve' : undefined })}
            refresh={closed => {
              if (closed) {
                setClosedId(item.id);
                setView(current => current.kind === 'case' && current.key === view.key ? current.origin ?? { kind: 'activity' } : current);
              }
              refreshIncident();
            }} />}
          <IncidentHistory id={item.id} api={incidents} expire={onExpired} revision={intervention + ':' + historyRevision} />
        </>}
        <EvidencePanel api={evidence} source={item.type === 'INCIDENT' ? 'incidents' : 'alerts'} id={item.id}
          expire={onExpired} canDelete={admin} />
      </div>}

      {central && view.kind === 'review' && <ReviewPanel evidence={evidence} canDelete={admin} initial={view.id}
        api={review} names={names} expire={onExpired} refresh={feed.reload} close={() => {
          setView(item && view.origin ? view.origin : view.origin?.origin ?? { kind: 'activity' });
          focus(item ? '#review-case' : view.origin?.origin ? '#camera-activity' : '#review-link');
        }} />}

      {central && view.kind === 'reports' && <section className="min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4">
        <button className="console-back hidden md:block" onClick={() => navigate('activity')}>← Volver a la actividad</button>
        <h2 className="text-lg">Buscar por incidencia</h2>
        <ReportLookup open={showReport} />
      </section>}
      {central && view.kind === 'report' && <ReportPanel key={view.id} id={view.id} api={incidents} expire={onExpired} canDelete={admin}
        close={() => { setView({ kind: 'reports' }); focus(row('report' + view.id)); }} refresh={() => {
          if (closedId === view.id) setClosedId(undefined);
          feed.reload();
        }} />}
    </div>
  </div>;
}
