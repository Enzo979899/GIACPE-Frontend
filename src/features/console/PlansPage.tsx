import { Link, useSearchParams } from 'react-router';
import type { Camera, CamerasPort } from '../cameras/cameras.ts';
import { PositionEditor } from './PositionEditor.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { HttpError, conflictMessage } from '../../shared/errors.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field, FileField } from '../../shared/ui/Field.tsx';
import { EmptyState, MasterDetail, StatusBadge, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import { exceedsPixelLimit, imageError, type PlanSummary, type PlansPort } from './plans.ts';
import { Modal } from '../../shared/ui/Modal.tsx';

type Props = { api: PlansPort; onExpired: () => void };

export function PlansPage({ api, onExpired, cameras, canEdit }: Props & { cameras: CamerasPort; canEdit: boolean }) {
  const [editing, setEditing] = useState<PlanSummary>();
  const [dialog, setDialog] = useState<'upload' | 'review'>();
  const [reviewId, setReviewId] = useState('');
  const load = useCallback(() => Promise.all([api.list(), api.archived()]), [api]);
  const records = useRecords(load, onExpired);
  const [plans = [], archived = []] = records.data ?? [];
  const [params, setParams] = useSearchParams();
  const [scope, setScope] = useState('');
  const catalog = useRecords(cameras.list, onExpired);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [desktop, setDesktop] = useState(() => matchMedia('(min-width: 48rem)').matches);
  useEffect(() => {
    const media = matchMedia('(min-width: 48rem)');
    const resize = () => setDesktop(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);

  const published = plans.filter(plan => plan.enabled);
  const unpublished = plans.filter(plan => !plan.enabled);
  const visible = scope === 'unpublished' ? unpublished : scope === 'published' ? published : plans;
  const explicit = visible.find(item => item.id === params.get('plano'));
  const selected = explicit ?? (desktop ? visible[0] : undefined);
  const reviewing = plans.find(item => item.id === reviewId);
  const availableCameras = catalog.loadError ? [] : catalog.data;

  function setPreview(id: string) {
    setParams(id ? { plano: id } : {}, { replace: true });
  }
  function showPlan(id: string) {
    setScope('');
    setPreview(id);
  }
  function open(next: 'upload' | 'review') {
    setError('');
    setNotice('');
    setReviewId(selected?.id ?? plans[0]?.id ?? '');
    setDialog(next);
  }
  function close() {
    setDialog(undefined);
    setError('');
  }

  async function run(action: () => Promise<string>, conflict = 'Comprueba si alguna cámara ya está en otro plano activo. Desactiva uno de los planos o retira la posición del plano sin publicar.') {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setNotice(await action());
      setDialog(undefined);
      records.reload();
    } catch (failure) {
      const status = failure instanceof HttpError ? failure.status : undefined;
      if (status === 401) onExpired();
      else if (status === 403) setError('No tienes permiso para gestionar planos.');
      else if (status === 413 || status === 415) setError('Usa un PNG o JPEG de hasta 10 MB y 25 megapíxeles.');
      else if (status === 400) setError('Comprueba el nombre y la validez de la imagen.');
      else if (status === 409 || status === 404) {
        setError(status === 404 ? 'El plano ya no está disponible. Actualiza los datos.' : conflictMessage(failure, conflict));
        records.reload();
      } else setError('No se pudo completar la operación. Actualiza los datos antes de reintentar.');
    } finally {
      setBusy(false);
    }
  }

  if (editing) return <PositionEditor api={api} cameras={cameras} plan={editing}
    onExpired={onExpired} close={() => { setEditing(undefined); records.reload(); catalog.reload(); }} />;

  return <div className="work-page space-y-4">
    <WorkspaceHeader title="Planos del recinto">
      <Button variant="secondary" disabled={busy || records.loading} onClick={() => { records.reload(); catalog.reload(); }}>Actualizar datos</Button>
      <Button variant="secondary" aria-haspopup="dialog" disabled={busy || records.loading || !plans.length || records.loadError}
        onClick={() => open('review')}>Revisar y asignar plano</Button>
      {canEdit && <Button aria-haspopup="dialog" disabled={busy} onClick={() => open('upload')}>Cargar plano</Button>}
    </WorkspaceHeader>
    {notice && <p role="status" className="text-mint">{notice}</p>}
    {!dialog && error && <p role="alert">{error}</p>}
    {records.loadError && <p role="alert">No se pudieron consultar los planos.</p>}
    {catalog.loadError && <p role="alert">No se pudieron consultar las cámaras. Actualiza los datos.</p>}
    {dialog === 'upload' && <UploadPlan busy={busy} error={error} close={close} submit={(name, image) => run(async () => {
      const created = await api.upload(name, image);
      showPlan(created.id);
      return 'Plano cargado sin publicar.';
    }, 'Comprueba que el nombre del plano esté disponible.')} />}
    {dialog === 'review' && <Modal wide title="Revisar y asignar plano" close={close}>
      <Field label="Plano">
        <select value={reviewId} disabled={busy || records.loading} onChange={event => {
          setError('');
          setReviewId(event.target.value);
        }}>
          {plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
        </select>
      </Field>
      {error && <p role="alert">{error}</p>}
      {records.loadError || !reviewing ? <p role="alert">Plano no disponible. Actualiza los datos.</p> :
        <Review key={reviewing.id} api={api} id={reviewing.id} onExpired={onExpired} cameras={availableCameras}
          actions={ready => <div className="flex flex-wrap items-center justify-between gap-2">
            {!busy && <Link className="console-back" to={'/asignaciones?asignar=' + encodeURIComponent(reviewing.id)}>Asignar a un efectivo</Link>}
            {reviewing.enabled ? <StatusBadge tone="positive">Publicado</StatusBadge> :
              canEdit && <Button disabled={!ready || busy || records.loading} onClick={() => run(async () => {
                await api.activate(reviewing.id);
                showPlan(reviewing.id);
                return 'Plano publicado.';
              })}>Publicar plano</Button>}
          </div>} />}
    </Modal>}
    {records.loading && <p role="status">Consultando planos…</p>}
    {!records.loading && !records.loadError && <>
      <div className={explicit ? 'hidden flex-wrap items-center gap-3 md:flex' : 'flex flex-wrap items-center gap-3'}>
        <SummaryFilters label="Filtrar planos" value={scope} disabled={busy} onChange={value => {
          setScope(value);
          setPreview('');
        }} options={[
          { id: '', label: 'Todos', count: plans.length },
          { id: 'published', label: 'Publicados', count: published.length },
          { id: 'unpublished', label: 'Sin publicar', count: unpublished.length },
          { id: 'archived', label: 'Archivados', count: archived.length },
        ]} />
        {catalog.data && !catalog.loadError && <Link className="text-sm text-mint hover:underline" to="/planos/camaras?estado=ACTIVE">
          Cámaras activas · {catalog.data.filter(c => c.status === 'ACTIVE').length}
        </Link>}
      </div>
      {scope === 'archived' ? <section className="work-scroll space-y-3">
        <h3>Planos archivados</h3>
        {!archived.length && <EmptyState>No hay planos archivados.</EmptyState>}
        <ul className="facility-list">
          {archived.map(item => <li key={item.id}>
            <strong>{item.name}</strong>
            {canEdit && <Button variant="secondary" disabled={busy} onClick={() => run(async () => {
              await api.restore(item.id);
              showPlan(item.id);
              return 'Plano recuperado.';
            })}>Recuperar plano</Button>}
          </li>)}
        </ul>
      </section> : <MasterDetail active={explicit?.id} back="Volver a planos" busy={busy} close={() => setPreview('')}
        placeholder="Selecciona un plano para ver sus cámaras."
        list={<>
          <h3>Planos</h3>
          {!visible.length && <EmptyState>{plans.length ? 'Sin planos para este filtro.' : 'No hay planos registrados.'}</EmptyState>}
          <ul>{visible.map(item => <li key={item.id}>
            <button type="button" className="directory-row" data-row={item.id} disabled={busy}
              aria-pressed={selected?.id === item.id} onClick={() => setPreview(item.id)}>
              <strong>{item.name}</strong>
              <StatusBadge tone={item.enabled ? 'positive' : 'neutral'}>{item.enabled ? 'Publicado' : 'Sin publicar'}</StatusBadge>
            </button>
          </li>)}</ul>
        </>}>
        {selected && <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3>{selected.name}</h3>
            <Link className="console-back" to={'/asignaciones?plano=' + encodeURIComponent(selected.id)}>Ver efectivos</Link>
          </div>
          <Review key={selected.id} api={api} id={selected.id} onExpired={onExpired} cameras={availableCameras} />
          {canEdit && <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button disabled={busy} onClick={() => setEditing(selected)}>Editar posiciones</Button>
            <Button variant="secondary" disabled={busy} onClick={() => run(async () => {
              if (selected.enabled) {
                await api.deactivate(selected.id);
                return 'Plano desactivado.';
              }
              await api.activate(selected.id);
              return 'Plano activado.';
            })}>{selected.enabled ? 'Desactivar plano' : 'Activar plano'}</Button>
            <ArchiveButton label={'plano ' + selected.name} disabled={busy}
              blocked={selected.enabled ? 'Desactiva el plano antes de archivarlo.' : undefined} onConfirm={() => run(async () => {
                await api.archivePlan(selected.id);
                setPreview('');
                return 'Plano archivado.';
              }, 'Reasigna a los efectivos o retira sus asignaciones y comprueba que el plano esté desactivado antes de archivarlo.')} />
          </div>}
        </>}
      </MasterDetail>}
    </>}
  </div>;
}

function UploadPlan({ busy, close, submit, error }: {
  busy: boolean; close: () => void; submit: (name: string, image: File) => void; error: string;
}) {
  const [name, setName] = useState('');
  const [image, setImage] = useState<File>();
  const [invalid, setInvalid] = useState('');
  const revision = useRef(0);

  async function validate(file?: File) {
    const current = ++revision.current;
    setImage(undefined);
    const reason = file ? imageError(file) : '';
    setInvalid(reason);
    if (!file || reason) return;
    const url = URL.createObjectURL(file);
    try {
      const preview = new Image();
      preview.src = url;
      await preview.decode();
      if (current !== revision.current) return;
      if (exceedsPixelLimit(preview.naturalWidth, preview.naturalHeight)) setInvalid('La imagen supera los 25 megapíxeles.');
      else setImage(file);
    } catch {
      if (current === revision.current) setInvalid('No se pudo leer la imagen. Selecciona un PNG o JPEG válido.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return <Modal title="Cargar plano" close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      if (name.trim() && image && !busy) submit(name.trim(), image);
    }}>
      <Field label="Nombre del plano">
        <input required maxLength={150} disabled={busy} value={name} onChange={event => setName(event.target.value)} />
      </Field>
      <FileField label="Imagen PNG o JPEG · hasta 10 MB y 25 megapíxeles"
        accept="image/png,image/jpeg" disabled={busy} onSelect={validate} />
      {(invalid || error) && <p role="alert">{invalid || error}</p>}
      <Button type="submit" disabled={!name.trim() || !image || busy}>Cargar plano</Button>
    </form>
  </Modal>;
}

function Review({ api, onExpired, id, actions, cameras = [] }: Props & {
  id: string; cameras?: Camera[]; actions?: (ready: boolean) => React.ReactNode;
}) {
  const load = useCallback(() => Promise.all([api.details(id), api.image(id)]), [api, id]);
  const { data, loadError } = useRecords(load, onExpired);
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cameraId, selectCamera] = useState('');
  useEffect(() => {
    if (!data || !image.current) return;
    const source = URL.createObjectURL(data[1]);
    image.current.src = source;
    return () => URL.revokeObjectURL(source);
  }, [data]);

  if (loadError || failed || (data && data[0].plan.id !== id)) {
    return <p role="alert">Plano no disponible para revisión. Actualiza los datos.</p>;
  }
  if (!data) return <p role="status">Preparando revisión…</p>;
  const [details] = data;
  const byId = new Map(cameras.map(camera => [camera.id, camera]));
  const markers = details.cameras.map(p => ({ ...p, label: 'Cámara ' + (byId.get(p.targetId)?.technicalReference ?? p.targetId) }));
  const selected = byId.get(cameraId);
  return <>
    <div className={actions ? 'space-y-3' : 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_14rem]'}>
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
          {!actions && <Link className="console-back" to={'/planos/camaras?camara=' + encodeURIComponent(selected.id)}>Ver cámara</Link>}
        </div>}
      </aside>
    </div>
    {actions?.(ready)}
  </>;
}
