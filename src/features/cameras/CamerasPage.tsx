import { useSearchParams } from 'react-router';
import { EmptyState, MasterDetail, StatusBadge, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import type { Camera, CameraInput, CamerasPort } from './cameras.ts';
import type { FloorPlansPort } from '../console/floorPlans.ts';
import { useRecords } from '../../shared/useRecords.ts';

const emptyInput: CameraInput = { technicalReference: '', status: 'ACTIVE' };

export function CamerasPage({ api, canEdit, onExpired, scope, onChanged, positionsRevision }: {
  api: CamerasPort; canEdit: boolean; onExpired: () => void;
  scope?: { id: string; enabled: boolean; plans: FloorPlansPort };
  positionsRevision?: number;
  onChanged?: () => void;
}) {
  const planId = scope?.id;
  const plans = scope?.plans;
  const load = useCallback(async () => {
    if (!planId || !plans) return api.list();
    const [cameras, details] = await Promise.all([api.list(), plans.details(planId)]);
    const placed = new Set(details.cameras.map(position => position.targetId));
    return cameras.filter(camera => placed.has(camera.id));
  }, [api, plans, planId]);
  const records = useRecords(load, onExpired);
  const [params, setParams] = useSearchParams();
  const detailId = params.get('camara');
  const status = params.get('estado') ?? '';
  const [query, search] = useState('');
  const [seenPositions, setSeenPositions] = useState(positionsRevision);
  if (seenPositions !== positionsRevision) {
    setSeenPositions(positionsRevision);
    records.reload();
  }
  const [input, setInput] = useState<CameraInput>(emptyInput);
  const [videoCamera, setVideoCamera] = useState<Camera>();
  const [reference, setReference] = useState('');
  const valid = Boolean(input.technicalReference.trim()) && input.technicalReference.length <= 255;
  const tracking = 'La cámara tiene un seguimiento de detección activo. Espera a que termine.';

  function replace(cameras: Camera[], saved: Camera) {
    return cameras.map(camera => camera.id === saved.id ? saved : camera);
  }

  async function changeStatus(camera: Camera) {
    const status = camera.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (await records.save(() => api.changeStatus(camera.id, status), replace,
      status === 'ACTIVE' ? 'Cámara activada.' : 'Cámara desactivada.',
      status === 'INACTIVE' ? tracking : 'No se pudo activar la cámara. Revisa su configuración.')) {
      onChanged?.();
    }
  }

  async function archive(camera: Camera) {
    if (await records.save(() => api.archive(camera.id), data => data, 'Cámara archivada.', tracking)) {
      if (detailId) setParams(status ? { estado: status } : {}, { replace: true });
      records.reload();
    }
  }

  async function remove(camera: Camera) {
    if (await records.save(() => api.delete(camera.id), data => data.filter(item => item.id !== camera.id),
      'Cámara eliminada.', 'Desactiva la cámara y los planos que la usan antes de eliminarla. Si tiene historial operativo, puedes archivarla.')) {
      if (!scope && detailId) setParams(status ? { estado: status } : {}, { replace: true });
      onChanged?.();
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!planId || !plans || !valid || records.busy) return;
    const payload = { ...input, technicalReference: input.technicalReference.trim() };
    if (await records.save(
      () => plans.createCamera(planId, payload),
      data => data,
      'Cámara creada en el centro del plano. Puedes moverla en el editor de posiciones.',
      'La referencia técnica ya existe.',
    )) {
      setInput(emptyInput);
      records.reload();
      onChanged?.();
    }
  }

  async function saveVideo(value: string | null) {
    if (!videoCamera || records.busy || value === '') return;
    if (await records.save(
      () => api.configureVideo(videoCamera.id, value),
      replace,
      value === null ? 'Vídeo retirado.' : 'Vídeo asociado.',
      'No se pudo cambiar el vídeo. Comprueba el estado de la cámara.',
    )) setVideoCamera(undefined);
  }

  const cameras = records.data ?? [];
  const visible = cameras.filter(camera => (!status || camera.status === status) &&
    camera.technicalReference.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
  const current = detailId ? visible.find(camera => camera.id === detailId) : visible[0];
  const feedback = <>
    {records.loading && <p role="status">Cargando cámaras…</p>}
    {records.loadError && <p role="alert">No se pudieron cargar las cámaras. <Button variant="secondary" onClick={records.reload}>Reintentar</Button></p>}
    {records.error && <p role="alert">{records.error}</p>}
    {records.notice && <p role="status">{records.notice}</p>}
  </>;
  if (!scope) {
    const disabled = records.loading || records.busy;
    function change(next: string, id?: string) {
      setVideoCamera(undefined);
      setParams({ ...(next && { estado: next }), ...(id && { camara: id }) }, { replace: true });
    }
    return <div className="space-y-4">
      <WorkspaceHeader title="Cámaras" disabled={disabled} refresh={records.reload} />
      {feedback}
      {!records.loadError && records.data && <>
        <SummaryFilters label="Estado de cámaras" value={status} disabled={disabled} onChange={value => change(value)}
          options={[
            { id: '', label: 'Todas', count: cameras.length },
            { id: 'ACTIVE', label: 'Activas', count: cameras.filter(c => c.status === 'ACTIVE').length },
            { id: 'INACTIVE', label: 'Inactivas', count: cameras.filter(c => c.status === 'INACTIVE').length },
          ]} />
        <MasterDetail back="Volver a cámaras" close={() => change(status)} busy={disabled}
          active={current?.id === detailId ? detailId : undefined} placeholder={detailId ? 'Cámara no disponible.' : 'Selecciona una cámara para ver sus detalles.'}
          list={<>
            <h3>Catálogo · {visible.length}</h3>
            <div className="border-b border-line p-3">
              <input aria-label="Buscar cámara" placeholder="Buscar por referencia" type="search" value={query} disabled={disabled}
                onChange={event => { search(event.target.value); change(status); }} />
            </div>
            {!visible.length && <EmptyState>{cameras.length ? 'Sin coincidencias.' : 'No hay cámaras registradas.'}</EmptyState>}
            <ul>{visible.map(camera => <li key={camera.id}>
              <button className="directory-row" disabled={disabled} data-row={camera.id} aria-pressed={current?.id === camera.id}
                onClick={() => change(status, camera.id)}>
                <strong>{camera.technicalReference}</strong>
                <StatusBadge tone={camera.status === 'ACTIVE' ? 'positive' : 'neutral'}>
                  {camera.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}
                </StatusBadge>
              </button>
            </li>)}</ul>
          </>}>
          {current && <>
            <h3>Datos de cámara · {current.technicalReference}</h3>
            <p>Vídeo: {current.videoReference ?? 'Sin asociar'}</p>
            {canEdit && videoCamera?.id !== current.id && <div className="flex flex-wrap gap-2">
              <Button disabled={disabled} onClick={() => {
                setVideoCamera(current);
                setReference(current.videoReference ?? '');
              }} aria-label={'Configurar vídeo de ' + current.technicalReference}>Configurar vídeo</Button>
              <ArchiveButton label={'cámara ' + current.technicalReference} disabled={disabled} onConfirm={() => archive(current)} />
              <ArchiveButton action="delete" label={'cámara ' + current.technicalReference} disabled={disabled}
                blocked={current.status === 'ACTIVE' ? 'Desactiva la cámara antes de eliminarla.' : undefined}
                onConfirm={() => remove(current)} />
            </div>}
            {canEdit && videoCamera && videoCamera.id === current?.id && <>
              <h3>Vídeo pregrabado de {videoCamera.technicalReference}</h3>
              <form className="max-w-lg" onSubmit={event => {
                event.preventDefault();
                void saveVideo(reference.trim());
              }}>
                <Field label="Referencia del vídeo">
                  <input required maxLength={255} disabled={disabled} value={reference}
                    onChange={event => setReference(event.target.value)} />
                </Field>
                <div className="facility-actions">
                  <Button type="submit" disabled={disabled || !reference.trim() || reference.trim() === videoCamera.videoReference}>Guardar vídeo</Button>
                  {videoCamera.videoReference && <ArchiveButton action="delete" verb="Retirar vídeo"
                    label={'de ' + videoCamera.technicalReference} disabled={disabled} onConfirm={() => void saveVideo(null)} />}
                  <Button variant="secondary" disabled={records.busy} onClick={() => setVideoCamera(undefined)}>Cancelar</Button>
                </div>
              </form>
            </>}
          </>}
        </MasterDetail>
      </>}
    </div>;
  }

  return (
    <Panel>
      <h2>Configuración de cámaras</h2>
      {feedback}
      {!records.loading && !records.loadError && records.data && (
        <>
          {records.data.length === 0 && <p>No hay cámaras registradas.</p>}
          <ul className="facility-list">
            {records.data.map((camera) => (
              <li key={camera.id}>
                <div><strong>{camera.technicalReference}</strong> · {camera.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}
                </div>
                <div className="facility-actions">
                  {canEdit && <>
                    <Button variant="secondary" disabled={records.busy} onClick={() => changeStatus(camera)}
                      aria-label={(camera.status === 'ACTIVE' ? 'Desactivar' : 'Activar') + ' cámara ' + camera.technicalReference}>
                      {camera.status === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                    </Button>
                    <ArchiveButton action="delete" label={'cámara ' + camera.technicalReference} disabled={records.busy}
                      blocked={camera.status === 'ACTIVE' ? 'Desactiva la cámara antes de eliminarla.'
                        : scope?.enabled ? 'Desactiva el plano antes de eliminar la cámara.' : undefined}
                      onConfirm={() => remove(camera)} />
                  </>}
                </div>
              </li>
            ))}
          </ul>

          {canEdit && <>
            <h3>Nueva cámara</h3>
            <form className="compact-form" onSubmit={submit}>
              <Field label="Referencia técnica">
                <input value={input.technicalReference} onChange={(event) => setInput({ ...input, technicalReference: event.target.value })} required maxLength={255} disabled={records.busy} />
              </Field>
              <Field label="Estado">
                <select value={input.status} disabled={records.busy} onChange={event =>
                  setInput({ ...input, status: event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE' })}>
                  <option value="ACTIVE">Activa</option>
                  <option value="INACTIVE">Inactiva</option>
                </select>
              </Field>
              <Button type="submit" disabled={records.busy || !valid}>Crear cámara</Button>
            </form>
          </>}
        </>
      )}
    </Panel>
  );
}
