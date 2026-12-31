import { matches, priorities, type Filters, type MarkerGroup } from '../operations/activeAttention.ts';
import { useCallback, useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { Camera } from '../cameras/cameras.ts';
import type { PlanSummary, PlansPort, Plan, Position } from './plans.ts';

type Props = {
  markers: MarkerGroup[];
  filters: Filters;
  plan?: Plan | null;
  pending: boolean;
  failed: boolean;
  retry: () => void;
  api: PlansPort;
  onExpired: () => void;
  cameras: Camera[];
  cameraId?: string;
  onCamera: (camera: Camera, marker: boolean) => void;
  summary?: PlanSummary;
  publishedPlans: Pick<ReturnType<typeof useRecords<PlanSummary[]>>, 'loading' | 'loadError' | 'reload' | 'data'>;
  cameraRecords: Pick<ReturnType<typeof useRecords<Camera[]>>, 'loading' | 'loadError' | 'reload'>;
  selectPlan: (summary: PlanSummary) => void;
  activity: number;
  showActivity: () => void;
};

export function PlanViewer(props: Props) {
  const { plan, pending, failed, retry, publishedPlans, summary, cameras, cameraRecords, activity } = props;

  return (
    <section aria-labelledby="plan" className="flex min-w-0 flex-col rounded-lg border border-line bg-surface">
      <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
        <h2 id="plan" tabIndex={-1} className="text-lg">Plano del recinto</h2>
        {publishedPlans.loading ? <p role="status">Cargando planos…</p> : publishedPlans.loadError ? <>
          <p role="alert">No se pudieron cargar los planos.</p>
          <Button variant="secondary" onClick={publishedPlans.reload}>Reintentar</Button>
        </> : !publishedPlans.data?.length ? <p className="text-sm text-muted">No hay planos activos.</p> :
          <select aria-label="Planos activos" className="max-w-full sm:max-w-56" value={summary?.id ?? ''}
            onChange={event => {
              const next = publishedPlans.data?.find(f => f.id === event.target.value);
              if (next) props.selectPlan(next);
            }}>
            {publishedPlans.data.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>}
      </header>
      <div className="plan-grid flex min-h-52 flex-1 flex-col items-center justify-center gap-3 p-5 text-center text-muted md:min-h-[45dvh]">
        {pending || (publishedPlans.loading && !plan) ? <p role="status">Cargando plano…</p> :
          failed ? <Failure retry={retry} /> :
          plan === null ? <p>El plano ya no está publicado.</p> :
          plan ? <PublishedPlan key={plan.plan.id} {...props} data={plan} /> :
          !publishedPlans.loadError && <p>Sin planos publicados.</p>}
      </div>
      {(plan || cameraRecords.loadError) && <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm text-muted">
        {plan && <div>
          <p>{plan.plan.name}</p>
          <button id="plan-activity" className="min-h-9 cursor-pointer text-mint hover:underline" onClick={props.showActivity}>
            Actividad del plano ({activity})
          </button>
        </div>}
        {cameraRecords.loading ? <p role="status">Cargando cámaras…</p> : cameraRecords.loadError ? <>
          <p role="alert">No se pudieron cargar las cámaras.</p>
          <Button variant="secondary" onClick={cameraRecords.reload}>Reintentar</Button>
        </> : !cameras.length ? <p>Sin cámaras asignadas.</p> :
          <select id="camera-select" aria-label="Cámaras asignadas" className="max-w-full text-content sm:max-w-56"
            value="" onChange={event => {
              const next = cameras.find(c => c.id === event.target.value);
              if (next) props.onCamera(next, false);
            }}>
            <option value="" disabled>Cámaras ({cameras.length})</option>
            {cameras.map(c => <option key={c.id} value={c.id}>{c.technicalReference}</option>)}
          </select>}
      </footer>}
    </section>
  );
}

function Failure({ retry }: { retry: () => void }) {
  return <>
    <p role="alert">No se pudo cargar el plano.</p>
    <Button variant="secondary" onClick={retry}>Reintentar</Button>
  </>;
}

function PublishedPlan({ markers, filters, api, data, onExpired, cameras, cameraId, onCamera }:
  Props & { data: Plan }) {
  const load = useCallback(() => api.image(data.plan.id), [api, data.plan.id]);
  const { data: image, loading, loadError, reload } = useRecords(load, onExpired);
  const [broken, setBroken] = useState(false);
  const attachImage = useCallback((element: HTMLImageElement | null) => {
    if (!element || !image) return;
    const url = URL.createObjectURL(image);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [image]);

  if (broken || loadError) return <Failure retry={() => { setBroken(false); reload(); }} />;
  if (loading || !image) return <p role="status">Cargando plano…</p>;

  const located = data.cameras.some(p => p.targetId === cameraId);
  return <>
    <div className="relative max-w-full">
      <img className="block max-h-[clamp(14rem,100dvh-30rem,50dvh)] max-w-full rounded" ref={attachImage} onError={() => setBroken(true)} alt={data.plan.name} />
      {data.cameras.map(position => {
        const camera = cameras.find(item => item.id === position.targetId);
        return camera && <Marker key={camera.id} position={position}
          group={markers.find(m => m.cameraId === camera.id)} filters={filters} label={camera.technicalReference}
          selected={cameraId === camera.id} onClick={() => onCamera(camera, true)} />;
      })}
    </div>
    {markers.length > 0 && <p className="text-sm">Actividad por cámara · A alta · M media · B baja</p>}
    {markers.some(m => m.members.some(e => !matches(e, filters))) &&
      <p className="text-sm">El contador muestra coincidencias / total cuando hay casos fuera del filtro.</p>}
    {cameraId && !located && <p className="text-sm">Selección sin posición en este plano.</p>}
  </>;
}

function Marker({ group, filters = {}, position, label, selected, onClick }: {
  group?: MarkerGroup; filters?: Filters;
  position: Position; label: string; selected: boolean; onClick: () => void;
}) {
  const count = group?.members.filter(e => matches(e, filters)).length;
  const priority = group && priorities[group.maxPriority];
  const badge = group?.maxPriority === 'HIGH' ? 'bg-[#ff777d]' : group?.maxPriority === 'MEDIUM' ? 'bg-[#f4bf68]' : 'bg-sky-300';
  const name = 'Cámara ' + label + (group
    ? ' · ' + count + ' de ' + group.total + ' · Prioridad ' + priority : '');
  return (
    <button type="button" aria-label={name} title={name} aria-pressed={selected} onClick={onClick}
      style={{ left: position.x * 100 + '%', top: position.y * 100 + '%' }}
      className={`absolute grid size-8 -translate-1/2 cursor-pointer place-items-center border-2 border-white bg-ink text-white shadow-md hover:z-20 hover:bg-selected focus-visible:z-30 aria-pressed:bg-mint aria-pressed:text-ink aria-pressed:ring-2 aria-pressed:ring-ink rounded-md`}>
      {group && <span className={'absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1 text-xs font-bold text-ink ' + badge}>
        {priority?.[0]} {count !== group.total && count + '/'}{group.total}
      </span>}
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="2">
        <path d="M2 6h13v12H2z M15 10l7-4v12l-7-4z" />
      </svg>
    </button>
  );
}
