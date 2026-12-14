import { HttpError } from '../../shared/errors.ts';
import { matches, priorities, type Filters, type MarkerGroup } from '../operations/activeAttention.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { Camera } from '../cameras/cameras.ts';
import type { Zone } from '../zones/zones.ts';
import type { FloorPlansPort, Position } from './floorPlans.ts';

type Props = {
  markers: MarkerGroup[];
  filters: Filters;
  target?: string;
  caseKey?: string;
  api: FloorPlansPort;
  onExpired: () => void;
  zones: Zone[];
  cameras: Camera[];
  zoneId?: string;
  cameraId?: string;
  onZone: (id: string) => void;
  onCamera: (camera: Camera) => void;
};

export function FloorViewer(props: Props) {
  const { data = [], loading, loadError, reload } = useRecords(props.api.floors, props.onExpired);
  const [floorId, setFloorId] = useState('');
  const floors = data.filter(floor => floor.enabled && floor.planId);
  const floor = floors.find(item => item.id === floorId) ?? floors[0];

  const manual = useRef(0);
  const { target, caseKey, api, onExpired } = props;
  useEffect(() => {
    if (!target || !data.length) return;
    const revision = manual.current;
    let cancelled = false;
    async function locate() {
      for (const candidate of data) {
        if (!candidate.enabled || !candidate.planId) continue;
        try {
          const result = await api.details(candidate.planId);
          if (cancelled || revision !== manual.current) return;
          if (result.plan.enabled && result.plan.floorId === candidate.id && result.plan.id === candidate.planId
            && result.cameras.some(c => c.targetId === target)) {
            setFloorId(candidate.id);
            return;
          }
        } catch (error) {
          if (cancelled || revision !== manual.current) return;
          if (error instanceof HttpError && error.status === 401) {
            onExpired();
            return;
          }
        }
      }
    }
    void locate();
    return () => { cancelled = true; };
  }, [caseKey, target, api, data, onExpired]);

  return (
    <section aria-labelledby="plan" className="flex min-w-0 flex-col rounded-lg border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <h2 id="plan" className="text-lg">Plano del recinto</h2>
        {floor && <select className="max-w-60" aria-label="Planta" value={floor.id}
          onChange={event => { manual.current++; setFloorId(event.target.value); }}>
          {floors.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
      </header>
      <div className="plan-grid flex min-h-52 flex-1 flex-col items-center justify-center gap-3 rounded-b-lg p-5 text-center text-muted lg:min-h-[60vh]">
        {loading ? <p role="status">Cargando plantas…</p> :
          loadError ? <Failure retry={reload} /> :
          floor?.planId ? <PublishedPlan key={floor.planId} {...props} id={floor.planId} floorId={floor.id} /> :
          <p>Sin planos publicados.</p>}
      </div>
    </section>
  );
}

function Failure({ retry }: { retry: () => void }) {
  return <>
    <p role="alert">No se pudo cargar el plano.</p>
    <Button variant="secondary" onClick={retry}>Reintentar</Button>
  </>;
}

function PublishedPlan({ markers, filters, api, id, floorId, onExpired, zones, cameras, zoneId, cameraId, onZone, onCamera }:
  Props & { id: string; floorId: string }) {
  const load = useCallback(async () => {
    const details = await api.details(id);
    if (!details.plan.enabled || details.plan.floorId !== floorId || details.plan.id !== id) return null;
    const image = await api.image(id);
    return { ...details, image };
  }, [api, id, floorId]);
  const { data, loading, loadError, reload } = useRecords(load, onExpired);
  const [broken, setBroken] = useState(false);
  const attachImage = useCallback((element: HTMLImageElement | null) => {
    if (!element || !data) return;
    const url = URL.createObjectURL(data.image);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [data]);

  if (broken || loadError) return <Failure retry={() => { setBroken(false); reload(); }} />;
  if (data === null) return <p>El plano ya no está publicado.</p>;
  if (loading || !data) return <p role="status">Cargando plano…</p>;

  const located = cameraId ? data.cameras.some(p => p.targetId === cameraId)
    : data.zones.some(p => p.targetId === zoneId);
  return <>
    <div className="relative">
      <img className="block max-h-[60vh] max-w-full rounded" ref={attachImage} onError={() => setBroken(true)} alt={data.plan.name} />
      {data.zones.map(position => {
        const zone = zones.find(item => item.id === position.targetId);
        return zone && <Marker key={zone.id} position={position} label={zone.name}
          selected={zoneId === zone.id} onClick={() => onZone(zone.id)} />;
      })}
      {data.cameras.map(position => {
        const camera = cameras.find(item => item.id === position.targetId);
        return camera && <Marker key={camera.id} position={position} camera
          group={markers.find(m => m.cameraId === camera.id)} filters={filters} label={camera.technicalReference}
          selected={cameraId === camera.id} onClick={() => onCamera(camera)} />;
      })}
    </div>
    <p className="text-sm">○ Zona · ▣ Cámara</p>
    {markers.length > 0 && <p className="text-sm">Actividad por cámara · A alta · M media · B baja</p>}
    {markers.some(m => m.members.some(e => !matches(e, filters))) &&
      <p className="text-sm">El contador muestra coincidencias / total cuando hay casos fuera del filtro.</p>}
    {(cameraId || zoneId) && !located && <p className="text-sm">Selección sin posición en esta planta.</p>}
  </>;
}

function Marker({ group, filters = {}, position, label, camera, selected, onClick }: {
  group?: MarkerGroup; filters?: Filters;
  position: Position; label: string; camera?: boolean; selected: boolean; onClick: () => void;
}) {
  const count = group?.members.filter(e => matches(e, filters)).length;
  const priority = group && priorities[group.maxPriority];
  const badge = group?.maxPriority === 'HIGH' ? 'bg-[#ff777d]' : group?.maxPriority === 'MEDIUM' ? 'bg-[#f4bf68]' : 'bg-sky-300';
  const name = (camera ? 'Cámara ' : 'Zona ') + label + (group
    ? ' · ' + count + ' de ' + group.total + ' · Prioridad ' + priority : '');
  return (
    <button type="button" aria-label={name} title={name} aria-pressed={selected} onClick={onClick}
      style={{ left: position.x * 100 + '%', top: position.y * 100 + '%' }}
      className={`absolute grid size-8 -translate-1/2 cursor-pointer place-items-center border-2 border-white bg-ink text-white shadow-md hover:z-20 hover:bg-selected focus-visible:z-30 aria-pressed:bg-mint aria-pressed:text-ink aria-pressed:ring-2 aria-pressed:ring-ink ${camera ? 'rounded-md' : 'rounded-full'}`}>
      {group && <span className={'absolute -top-4 left-1/2 whitespace-nowrap rounded px-1 text-xs font-bold text-ink ' + badge}>
        {priority?.[0]} {count !== group.total && count + '/'}{group.total}
      </span>}
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="2">
        {camera ? <path d="M2 6h13v12H2z M15 10l7-4v12l-7-4z" /> : <circle cx="12" cy="12" r="6" />}
      </svg>
    </button>
  );
}
