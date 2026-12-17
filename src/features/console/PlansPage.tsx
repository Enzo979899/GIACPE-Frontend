import type { CamerasPort } from '../cameras/cameras.ts';
import { PositionEditor } from './PositionEditor.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { HttpError, conflictMessage } from '../../shared/errors.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import { imageError, type FloorPlansPort } from './floorPlans.ts';

type PlanSummary = Awaited<ReturnType<FloorPlansPort['list']>>[number];

type Props = { api: FloorPlansPort; onExpired: () => void };

export function PlansPage({ api, onExpired, cameras, canEdit }: Props & { cameras: CamerasPort; canEdit: boolean }) {
  const [editing, setEditing] = useState<PlanSummary>();
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => Promise.all([api.floors(), api.list(), api.archived()]), [api]);
  const records = useRecords(load, onExpired);
  const [floors = [], plans = [], archived = []] = records.data ?? [];
  const [floorId, setFloorId] = useState('');
  const [planId, setPlanId] = useState('');
  const [preview, setPreview] = useState('');
  const [name, setName] = useState('');
  const [image, setImage] = useState<File>();
  const invalid = image && imageError(image);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const floor = floors.find(f => f.id === floorId);
  const available = plans.filter(p => !p.floorId);
  const plan = available.find(p => p.id === planId);
  const current = plans.find(p => p.id === floor?.planId);

  async function run(action: () => Promise<string>, conflict = 'Conflicto al guardar. Comprueba si hay cámaras activas o situadas en otro plano activo.') {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setNotice(await action());
      records.reload();
    } catch (failure) {
      const status = failure instanceof HttpError ? failure.status : undefined;
      if (status === 401) onExpired();
      else if (status === 403) setError('No tienes permiso para gestionar planos.');
      else if (status === 413 || status === 415) setError('Usa un PNG o JPEG de hasta 10 MB y 25 megapíxeles.');
      else if (status === 400) setError('Comprueba el nombre y la validez de la imagen.');
      else if (status === 409 || status === 404) {
        setError(status === 404 ? 'La planta o el plano ya no está disponible.' : conflictMessage(failure, conflict));
        records.reload();
      } else setError('No se pudo completar la operación. Actualiza los datos antes de reintentar.');
    } finally {
      setBusy(false);
    }
  }

  if (editing) return <PositionEditor api={api} cameras={cameras} plan={editing}
    onExpired={onExpired} close={() => { setEditing(undefined); records.reload(); }} />;

  return <Panel>
    <h2>Planos del recinto</h2>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {records.loadError && <p role="alert">No se pudieron consultar las plantas y los planos.</p>}
    <div className="facility-actions">
      <Button variant="secondary" disabled={busy || records.loading} onClick={records.reload}>Actualizar datos</Button>
      {canEdit && <Button aria-expanded={creating} onClick={() => setCreating(!creating)}>
        {creating ? 'Ocultar formulario' : 'Cargar o asignar plano'}
      </Button>}
    </div>
    {canEdit && creating && <fieldset disabled={busy || records.loading || records.loadError} className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
      <form className="compact-form" onSubmit={event => {
        event.preventDefault();
        if (!name.trim() || !image || invalid) return;
        const form = event.currentTarget;
        void run(async () => {
          setPlanId((await api.upload(name.trim(), image)).id);
          setName('');
          setImage(undefined);
          form.reset();
          return 'Plano cargado sin publicar.';
        }, 'Comprueba que el nombre del plano esté disponible.');
      }}>
        <h3 className="w-full">Cargar un plano</h3>
        <Field label="Nombre del plano">
          <input required maxLength={150} value={name} onChange={event => setName(event.target.value)} />
        </Field>
        <Field label="Imagen PNG o JPEG · hasta 10 MB y 25 megapíxeles">
          <input type="file" accept="image/png,image/jpeg" required onChange={event => setImage(event.target.files?.[0])} />
        </Field>
        {invalid && <p role="alert">{invalid}</p>}
        <Button type="submit" disabled={!name.trim() || !image || !!invalid}>Cargar plano</Button>
      </form>
      <div className="grid min-w-0 content-start gap-4">
        <h3>Revisar y publicar</h3>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Planta de destino">
            <select value={floorId} onChange={e => setFloorId(e.target.value)}>
              <option value="">Selecciona una planta</option>
              {floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </Field>
          <Field label="Plano sin asignar">
            <select value={planId} onChange={e => setPlanId(e.target.value)}>
              <option value="">Selecciona un plano</option>
              {available.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </div>
        {floor && <p>Plano actual · {current?.name ?? 'Sin plano'}</p>}
        {floor && plan && !records.loading && !records.loadError &&
          <Review key={[floor.id, floor.planId, plan.id].join(':')} api={api} onExpired={onExpired}
            id={plan.id} replacing={!!floor.planId} publish={reviewed => void run(async () => {
              await api.publish(floor.id, plan.id, reviewed);
              setPlanId('');
              return 'Plano publicado en ' + floor.name + '.';
            })} />}
      </div>
    </fieldset>}
    {records.loading && <p role="status">Consultando planos…</p>}
    {!records.loading && !records.loadError && <>
      {!plans.length && <p>No hay planos registrados.</p>}
      <ul className="facility-list">
        {plans.map(item => {
          const assigned = floors.find(f => f.id === item.floorId);
          return <li key={item.id}>
            <div>
              <strong>{item.name}</strong> · {item.enabled ? 'Publicado' : assigned ? 'Desactivado' : 'Sin asignar'}
              {assigned && <p className="text-sm text-muted">{assigned.name}</p>}
            </div>
            <div className="facility-actions">
              <Button variant="secondary" disabled={busy} aria-expanded={preview === item.id}
                onClick={() => setPreview(preview === item.id ? '' : item.id)}>
                {preview === item.id ? 'Ocultar plano' : 'Ver plano'}
              </Button>
              {canEdit && <>
                <Button variant="secondary" disabled={busy} onClick={() => setEditing(item)}>Editar posiciones</Button>
                {assigned && <Button variant="secondary" disabled={busy} onClick={() => run(async () => {
                  if (item.enabled) {
                    await api.deactivate(assigned.id);
                    return 'Plano desactivado.';
                  }
                  await api.publish(assigned.id, item.id, false);
                  return 'Plano activado.';
                })}>{item.enabled ? 'Desactivar plano' : 'Activar plano'}</Button>}
                <ArchiveButton label={'plano ' + item.name} disabled={busy} onConfirm={() => run(async () => {
                  await api.archivePlan(item.id);
                  if (preview === item.id) setPreview('');
                  if (planId === item.id) setPlanId('');
                  return 'Plano archivado.';
                }, 'Desactiva el plano antes de archivarlo.')} />
              </>}
            </div>
            {preview === item.id && <div className="col-span-full">
              <Review api={api} id={item.id} onExpired={onExpired} />
            </div>}
          </li>;
        })}
      </ul>
    </>}
    {!records.loading && !records.loadError && <section className="space-y-3">
      <h3>Planos archivados</h3>
      {!archived.length && <p>No hay planos archivados.</p>}
      <ul className="facility-list">
        {archived.map(item => <li key={item.id}>
          <strong>{item.name}</strong>
          {canEdit && <div className="facility-actions">
            <Button variant="secondary" disabled={busy} onClick={() => run(async () => {
              await api.restore(item.id);
              setPlanId(item.id);
              setCreating(true);
              return 'Plano recuperado. Selecciona la planta de destino para publicarlo.';
            })}>Recuperar para reasignar</Button>
          </div>}
        </li>)}
      </ul>
    </section>}
  </Panel>;
}

function Review({ api, onExpired, id, replacing = false, publish }: Props & {
  id: string; replacing?: boolean; publish?: (reviewed: boolean) => void;
}) {
  const load = useCallback(() => Promise.all([api.details(id), api.image(id)]), [api, id]);
  const { data, loadError } = useRecords(load, onExpired);
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  useEffect(() => {
    if (!data || !image.current) return;
    const source = URL.createObjectURL(data[1]);
    image.current.src = source;
    return () => URL.revokeObjectURL(source);
  }, [data]);

  if (loadError || failed || (data && (data[0].plan.id !== id || (publish && data[0].plan.floorId)))) {
    return <p role="alert">Plano no disponible para revisión. Actualiza los datos.</p>;
  }
  if (!data) return <p role="status">Preparando revisión…</p>;
  const [details] = data;
  const markers = details.cameras.map(p => ({ ...p, label: 'Cámara ' + p.targetId }));
  return <>
    <div className="relative overflow-hidden rounded-md">
      <img ref={image} alt={details.plan.name} className="w-full" onLoad={() => setReady(true)} onError={() => setFailed(true)} />
      {markers.map(({ label, x, y }) =>
        <span key={label} title={label} className="absolute size-3 -translate-1/2 rounded-full border-2 border-ink bg-mint"
          style={{ left: x * 100 + '%', top: y * 100 + '%' }} />)}
    </div>
    <p>Cámaras · {details.cameras.length}</p>
    <ul className="break-all text-sm text-muted">
      {markers.map(({ label, x, y }) =>
        <li key={label}>{label} · X {(x * 100).toFixed(1)} % · Y {(y * 100).toFixed(1)} %</li>)}
    </ul>
    {replacing && <label className="flex items-start gap-2">
      <input type="checkbox" disabled={!ready} checked={reviewed} onChange={e => setReviewed(e.target.checked)} />
      He revisado las posiciones de cámaras del nuevo plano. Las anteriores no se copian.
    </label>}
    {publish && <Button className="justify-self-end" disabled={!ready || (replacing && !reviewed)} onClick={() => publish(reviewed)}>
      {replacing ? 'Sustituir plano' : 'Publicar plano'}
    </Button>}
  </>;
}
