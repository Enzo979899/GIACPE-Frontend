import { useCallback, useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { CamerasPort } from '../cameras/cameras.ts';
import type { ZonesPort } from '../zones/zones.ts';
import { relativePoint, type FloorPlansPort, type Plan, type Target } from './floorPlans.ts';

export type Catalogs = { cameras: CamerasPort; zones: ZonesPort };
type Props = Catalogs & { api: FloorPlansPort; onExpired: () => void };
type Selection = { kind: Target; id: string; label: string };

export function PositionEditor({ plans, close, ...props }: Props & {
  plans: Plan['plan'][]; close: () => void;
}) {
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  return <Panel>
    <h2>Posiciones de cámaras y zonas</h2>
    <Button variant="secondary" disabled={busy} onClick={close}>Volver a planos</Button>
    <Field label="Plano para editar">
      <select value={id} disabled={busy} onChange={event => setId(event.target.value)}>
        <option value="">Selecciona un plano</option>
        {plans.map(plan => <option key={plan.id} value={plan.id}>
          {plan.name} · {plan.enabled ? 'Publicado' : plan.floorId ? 'Desactivado' : 'Sin asignar'}
        </option>)}
      </select>
    </Field>
    {id && <Placement key={id} {...props} id={id} setBusy={setBusy} />}
  </Panel>;
}

function Placement({ id, api, cameras, zones, onExpired, setBusy }: Props & {
  id: string; setBusy: (busy: boolean) => void;
}) {
  const load = useCallback(async () => {
    const [details, image, cameraList, zoneList] = await Promise.all([
      api.details(id), api.image(id), cameras.list(), zones.list(),
    ]);
    const targets: Selection[] = [
      ...cameraList.map(c => ({ kind: 'cameras' as const, id: c.id, label: 'Cámara ' + c.technicalReference })),
      ...zoneList.map(z => ({ kind: 'zones' as const, id: z.id, label: 'Zona ' + z.name })),
    ];
    return { details, image, targets };
  }, [api, id, cameras, zones]);
  const { data, loadError, busy, save, error, notice } = useRecords(load, onExpired);
  const [showResult, setShowResult] = useState(false);
  const [index, setIndex] = useState('');
  const [point, setPoint] = useState({ x: '', y: '' });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const image = data?.image;
  const attach = useCallback((element: HTMLImageElement | null) => {
    if (!element || !image) return;
    const url = URL.createObjectURL(image);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [image]);

  if (loadError || failed || (data && data.details.plan.id !== id)) {
    return <p role="alert">No se pudo abrir el plano. Vuelve a seleccionarlo para reintentar.</p>;
  }
  if (!data) return <p role="status">Cargando plano y elementos…</p>;
  const { details, targets } = data;
  const selected = index ? targets[Number(index)] : undefined;
  const valid = [point.x, point.y].every(v => v !== '' && Number(v) >= 0 && Number(v) <= 100);

  async function submit(target: Selection) {
    setBusy(true);
    const { kind, id: targetId } = target;
    await save(() => api.savePosition(id, kind, { targetId, x: Number(point.x) / 100, y: Number(point.y) / 100 }),
      (previous, saved) => ({
        ...previous,
        details: { ...previous.details, [kind]: [
          ...previous.details[kind].filter(p => p.targetId !== targetId), saved,
        ] },
      }), 'Posición guardada · ' + target.label,
      'Conflicto de posición. Comprueba si el elemento ya figura en otro plano activo.');
    setShowResult(true);
    setBusy(false);
  }

  return <fieldset disabled={busy || !ready} className="grid min-w-0 items-start gap-5 lg:grid-cols-[1fr_20rem]">
    <div className="relative min-w-0">
      <img ref={attach} alt={details.plan.name} className="block w-full rounded-md"
        onLoad={() => setReady(true)} onError={() => setFailed(true)} />
      {(['cameras', 'zones'] as const).map(kind => details[kind].map(p =>
        selected?.kind === kind && selected.id === p.targetId ? null :
          <span key={kind + p.targetId} style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
            className={'absolute size-3 -translate-1/2 border-2 border-white bg-ink ' + (kind === 'zones' ? 'rounded-full' : '')} />
      ))}
      {selected && <button type="button" aria-label="Situar en el plano" title="Pulsa Intro para centrar el punto"
        className="absolute inset-0 cursor-crosshair" onClick={event => {
          if (!event.detail) {
            setShowResult(false);
            setPoint({ x: '50', y: '50' });
            return;
          }
          const { x, y } = relativePoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
          setShowResult(false);
          setPoint({ x: String(+(100 * x).toFixed(4)), y: String(+(100 * y).toFixed(4)) });
        }} />}
      {selected && valid && <span role="img" aria-label={'Posición de ' + selected.label}
        style={{ left: point.x + '%', top: point.y + '%' }}
        className="pointer-events-none absolute size-5 -translate-1/2 rounded-full border-2 border-ink bg-mint ring-2 ring-white" />}
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (selected && valid && !busy) void submit(selected);
    }}>
      <Field label="Cámara o zona">
        <select value={index} onChange={event => {
          const value = event.target.value;
          setShowResult(false);
          setIndex(value);
          const target = value ? targets[Number(value)] : undefined;
          const saved = target && details[target.kind].find(p => p.targetId === target.id);
          setPoint(saved ? { x: String(saved.x * 100), y: String(saved.y * 100) } : { x: '', y: '' });
        }}>
          <option value="">{targets.length ? 'Selecciona un elemento' : 'Sin elementos disponibles'}</option>
          {targets.map((target, i) => <option key={target.kind + target.id} value={i}>{target.label}</option>)}
        </select>
      </Field>
      <p className="text-sm text-muted">Toca el plano o introduce porcentajes desde la esquina superior izquierda. El punto menta indica la posición elegida.</p>
      {(['x', 'y'] as const).map(axis => <Field key={axis} label={axis === 'x' ? 'X horizontal (%)' : 'Y vertical (%)'}>
        <input type="number" min="0" max="100" step="any" required disabled={!selected} value={point[axis]}
          onChange={event => {
            setShowResult(false);
            setPoint({ ...point, [axis]: event.target.value });
          }} />
      </Field>)}
      <Button type="submit" disabled={!selected || !valid}>Guardar posición</Button>
      {showResult && notice && <p role="status">{notice}</p>}
      {showResult && error && <p role="alert">{error}</p>}
    </form>
  </fieldset>;
}
