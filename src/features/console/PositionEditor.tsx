import { CamerasPage } from '../cameras/CamerasPage.tsx';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { useCallback, useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { CamerasPort } from '../cameras/cameras.ts';
import { relativePoint, type FloorPlansPort, type Plan } from './floorPlans.ts';

type Props = { cameras: CamerasPort; api: FloorPlansPort; onExpired: () => void };
type Selection = { id: string; label: string };

export function PositionEditor({ plan, close, ...props }: Props & {
  plan: Plan['plan']; close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [positionsRevision, setPositionsRevision] = useState(0);
  return <>
    <Panel>
      <h2>Posiciones de cámaras · {plan.name}</h2>
      <Button variant="secondary" disabled={busy} onClick={close}>Volver a planos</Button>
      <Placement key={revision} {...props} id={plan.id} setBusy={setBusy}
        onPositionsChanged={() => setPositionsRevision(value => value + 1)} />
    </Panel>
    <CamerasPage api={props.cameras} canEdit onExpired={props.onExpired}
      positionsRevision={positionsRevision} scope={{ id: plan.id, enabled: plan.enabled, plans: props.api }} onChanged={() => setRevision(value => value + 1)} />
  </>;
}

function Placement({ id, api, cameras, onExpired, setBusy, onPositionsChanged }: Props & {
  id: string; setBusy: (busy: boolean) => void; onPositionsChanged: () => void;
}) {
  const load = useCallback(async () => {
    const [details, image, cameraList] = await Promise.all([
      api.details(id), api.image(id), cameras.list(),
    ]);
    const targets = cameraList.map(c => ({ id: c.id, label: 'Cámara ' + c.technicalReference }));
    return { details, image, targets };
  }, [api, id, cameras]);
  const { data, loadError, busy, save, error, notice } = useRecords(load, onExpired);
  const [showResult, setShowResult] = useState(false);
  const [cameraId, setCameraId] = useState('');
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
  const selected = targets.find(target => target.id === cameraId);
  const valid = [point.x, point.y].every(v => v !== '' && Number(v) >= 0 && Number(v) <= 100);

  async function submit(target: Selection) {
    setBusy(true);
    const { id: targetId } = target;
    const saved = await save(() => api.savePosition(id, { targetId, x: Number(point.x) / 100, y: Number(point.y) / 100 }),
      (previous, saved) => ({
        ...previous,
        details: { ...previous.details, cameras: [
          ...previous.details.cameras.filter(p => p.targetId !== targetId), saved,
        ] },
      }), 'Posición guardada · ' + target.label,
      'Conflicto de posición. Comprueba si la cámara ya figura en otro plano activo.');
    if (saved && !details.cameras.some(position => position.targetId === targetId)) onPositionsChanged();
    setShowResult(true);
    setBusy(false);
  }

  async function remove(target: Selection) {
    setBusy(true);
    const removed = await save(() => api.removePosition(id, target.id), previous => ({
      ...previous, details: { ...previous.details, cameras: previous.details.cameras.filter(p => p.targetId !== target.id) },
    }), 'Posición retirada.', 'Desactiva el plano antes de retirar una cámara.');
    if (removed) {
      setPoint({ x: '', y: '' });
      onPositionsChanged();
    }
    setShowResult(true);
    setBusy(false);
  }

  return <fieldset disabled={busy || !ready} className="grid min-w-0 items-start gap-5 lg:grid-cols-[1fr_20rem]">
    <div className="relative min-w-0">
      <img ref={attach} alt={details.plan.name} className="block w-full rounded-md"
        onLoad={() => setReady(true)} onError={() => setFailed(true)} />
      {details.cameras.map(p => selected?.id === p.targetId ? null :
        <span key={p.targetId} style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
          className="absolute size-3 -translate-1/2 border-2 border-white bg-ink" />
      )}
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
      <Field label="Cámara">
        <select value={cameraId} onChange={event => {
          const value = event.target.value;
          setShowResult(false);
          setCameraId(value);
          const saved = details.cameras.find(p => p.targetId === value);
          setPoint(saved ? { x: String(saved.x * 100), y: String(saved.y * 100) } : { x: '', y: '' });
        }}>
          <option value="">{targets.length ? 'Selecciona una cámara' : 'Sin cámaras disponibles'}</option>
          {targets.map(target => <option key={target.id} value={target.id}>{target.label}</option>)}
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
      <div className="facility-actions">
        {selected && details.cameras.some(p => p.targetId === selected.id) && (details.plan.enabled
          ? <p className="text-sm text-muted">Desactiva el plano para retirar la posición.</p>
          : <ArchiveButton action="delete" verb="Retirar posición" label={selected.label} disabled={busy} onConfirm={() => void remove(selected)} />)}
        <Button type="submit" disabled={!selected || !valid}>Guardar posición</Button>
      </div>
      {showResult && notice && <p role="status">{notice}</p>}
      {showResult && error && <p role="alert">{error}</p>}
    </form>
  </fieldset>;
}
