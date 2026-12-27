import { Link, useSearchParams } from 'react-router';
import type { Camera, CamerasPort } from '../cameras/cameras.ts';
import { PositionEditor } from './PositionEditor.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { HttpError, conflictMessage } from '../../shared/errors.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { EmptyState, MasterDetail, StatusBadge, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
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
  const [params, setParams] = useSearchParams();
  const preview = params.get('plano') ?? '';
  const [scope, setScope] = useState('');
  const loadCameras = useCallback(() => cameras.list(), [cameras]);
  const catalog = useRecords(loadCameras, onExpired);
  function setPreview(id: string) {
    setParams(id ? { plano: id } : {}, { replace: true });
  }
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

  const published = plans.filter(p => p.enabled);
  const visible = scope === 'available' ? available : scope === 'published' ? published : plans;
  const selected = visible.find(item => item.id === preview);
  const assigned = floors.find(f => f.id === selected?.floorId);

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
    onExpired={onExpired} close={() => { setEditing(undefined); records.reload(); catalog.reload(); }} />;

  return <div className="space-y-4">
    <WorkspaceHeader title="Planos del recinto">
      <Button variant="secondary" disabled={busy || records.loading} onClick={() => { records.reload(); catalog.reload(); }}>Actualizar datos</Button>
      {canEdit && <Button aria-expanded={creating} disabled={busy} onClick={() => {
        setCreating(!creating);
        setImage(undefined);
      }}>{creating ? 'Ocultar formulario' : 'Cargar o asignar plano'}</Button>}
    </WorkspaceHeader>
    {notice && <p role="status" className="text-mint">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {records.loadError && <p role="alert">No se pudieron consultar las plantas y los planos.</p>}
    {catalog.loadError && <p role="alert">No se pudieron consultar las cámaras. Actualiza los datos.</p>}
    {canEdit && creating && <fieldset disabled={busy || records.loading || records.loadError} className="grid min-w-0 items-start gap-6 rounded-lg border border-line bg-surface p-4 lg:grid-cols-2">
      <form className="grid min-w-0 gap-4" onSubmit={event => {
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
            <select id="plan-destination" value={floorId} onChange={e => setFloorId(e.target.value)}>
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
            id={plan.id} cameras={catalog.loadError ? [] : catalog.data} replacing={!!floor.planId} publish={reviewed => void run(async () => {
              await api.publish(floor.id, plan.id, reviewed);
              setPlanId('');
              return 'Plano publicado en ' + floor.name + '.';
            })} />}
      </div>
    </fieldset>}
    {records.loading && <p role="status">Consultando planos…</p>}
    {!records.loading && !records.loadError && <>
      <div className={selected ? 'hidden flex-wrap items-center gap-3 md:flex' : 'flex flex-wrap items-center gap-3'}>
        <SummaryFilters label="Filtrar planos" value={scope} disabled={busy} onChange={value => {
          setScope(value);
          setPreview('');
        }} options={[
          { id: '', label: 'Todos', count: plans.length },
          { id: 'published', label: 'Publicados', count: published.length },
          { id: 'available', label: 'Sin asignar', count: available.length },
          { id: 'archived', label: 'Archivados', count: archived.length },
        ]} />
        <Link className="text-sm text-mint hover:underline" to="/planos/plantas?estado=active">Plantas activas · {floors.filter(f => f.enabled).length}</Link>
        {catalog.data && !catalog.loadError && <Link className="text-sm text-mint hover:underline" to="/planos/camaras?estado=ACTIVE">
          Cámaras activas · {catalog.data.filter(c => c.status === 'ACTIVE').length}
        </Link>}
      </div>
      {scope === 'archived' ? <section className="space-y-3">
        <h3>Planos archivados</h3>
        {!archived.length && <EmptyState>No hay planos archivados.</EmptyState>}
        <ul className="facility-list">
          {archived.map(item => <li key={item.id}>
            <strong>{item.name}</strong>
            {canEdit && <Button variant="secondary" disabled={busy} onClick={() => run(async () => {
              await api.restore(item.id);
              setPlanId(item.id);
              setCreating(true);
              setScope('');
              return 'Plano recuperado. Selecciona la planta de destino para publicarlo.';
            })}>Recuperar para reasignar</Button>}
          </li>)}
        </ul>
      </section> : <MasterDetail active={selected?.id} back="Volver a planos" busy={busy} close={() => setPreview('')}
        placeholder="Selecciona un plano para ver sus cámaras y la planta asignada."
        list={<>
          <h3>Plantas y planos</h3>
          {!visible.length && <EmptyState>{plans.length ? 'Sin planos para este filtro.' : 'No hay planos registrados.'}</EmptyState>}
          <ul>{visible.map(item => {
            const location = floors.find(f => f.id === item.floorId);
            return <li key={item.id}>
              <button type="button" className="directory-row" data-row={item.id} disabled={busy}
                aria-pressed={selected?.id === item.id} onClick={() => setPreview(item.id)}>
                <span><strong>{location?.name ?? item.name}</strong>{location && <small>{item.name}</small>}</span>
                <StatusBadge tone={item.enabled ? 'positive' : 'neutral'}>
                  {item.enabled ? 'Publicado' : location ? 'Desactivado' : 'Sin asignar'}
                </StatusBadge>
              </button>
            </li>;
          })}
          {!scope && floors.filter(item => !item.planId).map(item => <li key={'floor:' + item.id}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span>{item.name} · Sin plano</span>
              {canEdit && <button className="console-back" disabled={busy} onClick={() => {
                setFloorId(item.id);
                setCreating(true);
                requestAnimationFrame(() => document.getElementById('plan-destination')?.focus());
              }}>Asignar plano</button>}
            </div>
          </li>)}</ul>
        </>}>
        {selected && <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3>{selected.name}{assigned && ' · ' + assigned.name}</h3>
            {assigned && <Link className="console-back" to={'/asignaciones?planta=' + encodeURIComponent(assigned.id)}>Ver efectivos</Link>}
          </div>
          <Review key={selected.id} api={api} id={selected.id} onExpired={onExpired}
            cameras={catalog.loadError ? [] : catalog.data} />
          {canEdit && <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button disabled={busy} onClick={() => { setImage(undefined); setEditing(selected); }}>Editar posiciones</Button>
            {assigned && <Button variant="secondary" disabled={busy} onClick={() => run(async () => {
              if (selected.enabled) {
                await api.deactivate(assigned.id);
                return 'Plano desactivado.';
              }
              await api.publish(assigned.id, selected.id, false);
              return 'Plano activado.';
            })}>{selected.enabled ? 'Desactivar plano' : 'Activar plano'}</Button>}
            <ArchiveButton label={'plano ' + selected.name} disabled={busy} onConfirm={() => run(async () => {
              await api.archivePlan(selected.id);
              setPreview('');
              if (planId === selected.id) setPlanId('');
              return 'Plano archivado.';
            }, 'Desactiva el plano antes de archivarlo.')} />
          </div>}
        </>}
      </MasterDetail>}
    </>}
  </div>;
}

function Review({ api, onExpired, id, replacing = false, publish, cameras = [] }: Props & {
  id: string; cameras?: Camera[]; replacing?: boolean; publish?: (reviewed: boolean) => void;
}) {
  const load = useCallback(() => Promise.all([api.details(id), api.image(id)]), [api, id]);
  const { data, loadError } = useRecords(load, onExpired);
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cameraId, selectCamera] = useState('');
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
  const byId = new Map(cameras.map(camera => [camera.id, camera]));
  const markers = details.cameras.map(p => ({ ...p, label: 'Cámara ' + (byId.get(p.targetId)?.technicalReference ?? p.targetId) }));
  const selected = byId.get(cameraId);
  return <>
    <div className={publish ? 'space-y-3' : 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_14rem]'}>
      <div className="relative mx-auto w-full min-w-0 rounded-md">
        <img ref={image} alt={details.plan.name} className="block w-full rounded-md" onLoad={() => setReady(true)} onError={() => setFailed(true)} />
        {markers.map(({ targetId, label, x, y }, index) =>
          <button type="button" key={targetId} aria-label={label} aria-pressed={cameraId === targetId}
            onClick={() => selectCamera(targetId)}
            className="absolute grid size-8 -translate-1/2 cursor-pointer place-items-center rounded-full border-2 border-ink bg-mint text-sm font-bold text-ink aria-pressed:bg-ink aria-pressed:text-mint aria-pressed:ring-2 aria-pressed:ring-mint"
            style={{ left: 'clamp(1rem, ' + x * 100 + '%, 100% - 1rem)', top: 'clamp(1rem, ' + y * 100 + '%, 100% - 1rem)' }}>{index + 1}</button>)}
      </div>
      <aside className="min-w-0 space-y-3 text-sm">
        <h4 className="font-semibold">Cámaras · {markers.length}</h4>
        {!markers.length && <p className="text-muted">Sin posiciones registradas.</p>}
        {markers.map(({ targetId, label, x, y }, index) =>
          <button type="button" key={targetId} onClick={() => selectCamera(targetId)} aria-pressed={cameraId === targetId}
            className="block w-full cursor-pointer rounded-md bg-ink p-2 text-left aria-pressed:bg-selected">
            {index + 1} · {label}
            <span className="block text-xs text-muted">X {(x * 100).toFixed(1)} % · Y {(y * 100).toFixed(1)} %</span>
          </button>)}
        {selected && <div className="space-y-2 border-t border-line pt-3" aria-live="polite">
          <strong>{selected.technicalReference}</strong>
          <p>{selected.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}</p>
          <p>Vídeo: {selected.videoReference ?? 'Sin asociar'}</p>
          {!publish && <Link className="console-back" to={'/planos/camaras?camara=' + encodeURIComponent(selected.id)}>Ver cámara</Link>}
        </div>}
      </aside>
    </div>
    {replacing && <label className="flex items-start gap-2">
      <input type="checkbox" disabled={!ready} checked={reviewed} onChange={e => setReviewed(e.target.checked)} />
      He revisado las posiciones de cámaras del nuevo plano. Las anteriores no se copian.
    </label>}
    {publish && <Button className="justify-self-end" disabled={!ready || (replacing && !reviewed)} onClick={() => publish(reviewed)}>
      {replacing ? 'Sustituir plano' : 'Publicar plano'}
    </Button>}
  </>;
}
