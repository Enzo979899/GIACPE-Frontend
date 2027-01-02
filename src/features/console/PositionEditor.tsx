import { CamerasPage } from '../cameras/CamerasPage.tsx';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { useCallback, useState } from 'react';
import { Modal } from '../../shared/ui/Modal.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { CameraInput, CamerasPort } from '../cameras/cameras.ts';
import { relativePoint, type PlansPort, type PlanSummary } from './plans.ts';

type Props = { cameras: CamerasPort; api: PlansPort; onExpired: () => void };
type Selection = { id: string; label: string };

export function PositionEditor({ plan, close, ...props }: Props & {
  plan: PlanSummary; close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [positionsRevision, setPositionsRevision] = useState(0);
  return <div className="work-page space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>Posiciones de cámaras · {plan.name}</h2>
      <Button variant="secondary" disabled={busy} onClick={close}>Volver a planos</Button>
    </div>
    <div className="work-scroll space-y-4">
      <Panel>
        <Placement key={revision} {...props} id={plan.id} setBusy={setBusy}
          onPositionsChanged={() => setPositionsRevision(value => value + 1)} />
      </Panel>
      <CamerasPage api={props.cameras} canEdit onExpired={props.onExpired}
        positionsRevision={positionsRevision} scope={{ id: plan.id, enabled: plan.enabled, plans: props.api }}
        onChanged={() => setRevision(value => value + 1)} />
    </div>
  </div>;
}

function Placement({ id, api, cameras, onExpired, setBusy, onPositionsChanged }: Props & {
  id: string; setBusy: (busy: boolean) => void; onPositionsChanged: () => void;
}) {
  const load = useCallback(async () => {
    const [details, image, cameraList, freeCameras] = await Promise.all([
      api.details(id), api.image(id), cameras.list(), cameras.unassigned(),
    ]);
    const targets = cameraList.map(c => ({ id: c.id, label: 'Cámara ' + c.technicalReference }));
    const unassigned = freeCameras.map(c => ({ id: c.id, label: 'Cámara ' + c.technicalReference }));
    return { details, image, targets, unassigned };
  }, [api, id, cameras]);
  const [creating, setCreating] = useState(false);
  const { data, loadError, loading, reload, busy, save, error, notice } = useRecords(load, onExpired);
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
  const { details, targets, unassigned } = data;
  const selected = targets.find(target => target.id === cameraId);
  const free = unassigned.filter(target => !details.cameras.some(p => p.targetId === target.id));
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
      'Esta cámara ya está vinculada a otro plano. Retira primero su posición en el plano de origen.');
    if (saved) {
      if (!details.cameras.some(position => position.targetId === targetId)) onPositionsChanged();
      reload();
    } else reload();
    setShowResult(true);
    setBusy(false);
  }

  async function remove(target: Selection) {
    setBusy(true);
    const removed = await save(() => api.removePosition(id, target.id), previous => ({
      ...previous, details: { ...previous.details, cameras: previous.details.cameras.filter(p => p.targetId !== target.id) },
    }), 'Posición retirada.', 'Desactiva el plano antes de retirar una cámara.');
    if (removed) {
      setCameraId('');
      setPoint({ x: '', y: '' });
      onPositionsChanged();
      reload();
    }
    setShowResult(true);
    setBusy(false);
  }

  async function create(input: CameraInput) {
    setBusy(true);
    const saved = await save(async () => {
      const position = await api.createCamera(id, input);
      setCameraId(position.targetId);
      setPoint({ x: String(position.x * 100), y: String(position.y * 100) });
    }, previous => previous, 'Cámara creada en el centro del plano.', 'La referencia técnica ya existe.');
    setBusy(false);
    if (saved) {
      setCreating(false);
      reload();
      onPositionsChanged();
    }
    setShowResult(true);
  }

  return <>
    {creating && <NewCamera busy={busy} error={showResult ? error : ''} submit={create} close={() => {
      setCreating(false);
      setShowResult(false);
    }} />}
    <fieldset disabled={busy || loading || !ready} className="grid min-w-0 items-start gap-5 lg:grid-cols-[1fr_20rem]">
      <div className="relative min-w-0">
        <img ref={attach} alt={details.plan.name} className="block w-full rounded-md"
          onLoad={() => setReady(true)} onError={() => setFailed(true)} />
        {details.cameras.map(p => selected?.id === p.targetId ? null :
          <button type="button" key={p.targetId} style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
            aria-label={'Editar ' + (targets.find(t => t.id === p.targetId)?.label ?? p.targetId)}
            onClick={() => {
              setCameraId(p.targetId);
              setPoint({ x: String(p.x * 100), y: String(p.y * 100) });
              setShowResult(false);
            }}
            className="absolute z-10 size-5 -translate-1/2 rounded-full border-2 border-white bg-ink focus-visible:ring-2 focus-visible:ring-mint" />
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
        <Field label="Cámaras sin asignar">
          <select value={free.some(t => t.id === cameraId) ? cameraId : ''} disabled={!free.length} onChange={event => {
            const value = event.target.value;
            setShowResult(false);
            setCameraId(value);
            setPoint({ x: '', y: '' });
          }}>
            <option value="">{free.length ? 'Selecciona una cámara' : 'No hay cámaras sin asignar'}</option>
            {free.map(target => <option key={target.id} value={target.id}>{target.label}</option>)}
          </select>
        </Field>
        {selected && <p role="status">{selected.label}{details.cameras.some(p => p.targetId === selected.id) ? ' · En este plano' : ' · Sin asignar'}</p>}
        <p className="text-sm text-muted">Toca el plano o introduce porcentajes desde la esquina superior izquierda. El punto menta indica la posición elegida.</p>
        {(['x', 'y'] as const).map(axis => <Field key={axis} label={axis === 'x' ? 'X horizontal (%)' : 'Y vertical (%)'}>
          <input type="number" min="0" max="100" step="any" required disabled={!selected} value={point[axis]}
            onChange={event => {
              setShowResult(false);
              setPoint({ ...point, [axis]: event.target.value });
            }} />
        </Field>)}
        <div className="facility-actions empty:hidden">
          {selected && details.cameras.some(p => p.targetId === selected.id) && (details.plan.enabled
            ? <p className="text-sm text-muted">Desactiva el plano para retirar la posición.</p>
            : <ArchiveButton action="delete" verb="Retirar posición" label={selected.label} disabled={busy} onConfirm={() => void remove(selected)} />)}
        </div>
        <div className="flex flex-wrap items-stretch justify-end gap-2">
          <Button variant="secondary" className="px-1! sm:px-2!" aria-haspopup="dialog" onClick={() => {
            setShowResult(false);
            setCreating(true);
          }}>Nueva cámara</Button>
          <Button className="px-1! sm:px-2!" type="submit" disabled={!selected || !valid}>Guardar posición</Button>
        </div>
        {showResult && notice && <p role="status">{notice}</p>}
        {!creating && showResult && error && <p role="alert">{error}</p>}
      </form>
    </fieldset>
  </>;
}

function NewCamera({ busy, error, submit, close }: {
  busy: boolean; error: string; submit: (input: CameraInput) => void; close: () => void;
}) {
  const [reference, setReference] = useState('');
  const [status, setStatus] = useState<CameraInput['status']>('ACTIVE');
  const technicalReference = reference.trim();
  const valid = !!technicalReference && reference.length <= 255;
  return <Modal title="Nueva cámara" close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      if (valid && !busy) submit({ technicalReference, status });
    }}>
      <Field label="Referencia técnica">
        <input required maxLength={255} disabled={busy} value={reference} onChange={event => setReference(event.target.value)} />
      </Field>
      <Field label="Estado">
        <select value={status} disabled={busy} onChange={event => setStatus(event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE')}>
          <option value="ACTIVE">Activa</option>
          <option value="INACTIVE">Inactiva</option>
        </select>
      </Field>
      {error && <p role="alert">{error}</p>}
      <Button type="submit" disabled={busy || !valid}>Crear cámara</Button>
    </form>
  </Modal>;
}
