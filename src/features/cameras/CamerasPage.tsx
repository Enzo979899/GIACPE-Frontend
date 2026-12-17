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
  const [detailId, setDetailId] = useState('');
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
      if (videoCamera?.id === camera.id) setVideoCamera(undefined);
      records.reload();
    }
  }

  async function remove(camera: Camera) {
    if (await records.save(() => api.delete(camera.id), data => data.filter(item => item.id !== camera.id),
      'Cámara eliminada.', 'Desactiva la cámara y los planos que la usan antes de eliminarla. Si tiene historial operativo, puedes archivarla.')) {
      if (videoCamera?.id === camera.id) setVideoCamera(undefined);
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

  return (
    <Panel>
      <h2>{scope ? "Configuración de cámaras" : "Cámaras"}</h2>
      {records.loading && <p role="status">Cargando cámaras…</p>}
      {records.loadError && <p role="alert">No se pudieron cargar las cámaras. <Button variant="secondary" onClick={records.reload}>Reintentar</Button></p>}
      {records.error && <p role="alert">{records.error}</p>}
      {records.notice && <p role="status">{records.notice}</p>}
      {!records.loading && !records.loadError && records.data && (
        <>
          {records.data.length === 0 && <p>No hay cámaras registradas.</p>}
          <ul className="facility-list">
            {records.data.map((camera) => (
              <li key={camera.id}>
                <div><strong>{camera.technicalReference}</strong> · {camera.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}
                {(!scope && detailId === camera.id) &&
                  <p className="text-sm text-muted wrap-anywhere">Vídeo: {camera.videoReference ?? 'Sin asociar'}</p>}
                </div>
                <div className="facility-actions">
                  {!scope && <Button variant="secondary" aria-expanded={detailId === camera.id}
                    onClick={() => setDetailId(detailId === camera.id ? '' : camera.id)}>
                    {detailId === camera.id ? 'Ocultar detalles' : 'Ver cámara'}
                  </Button>}
                  {canEdit && <>
                    {!scope && <Button variant="secondary" disabled={records.busy} onClick={() => {
                      setDetailId(camera.id);
                      setVideoCamera(camera);
                      setReference(camera.videoReference ?? '');
                    }} aria-label={'Configurar vídeo de ' + camera.technicalReference}>Configurar vídeo</Button>}
                    {scope && <Button variant="secondary" disabled={records.busy} onClick={() => changeStatus(camera)}
                      aria-label={(camera.status === 'ACTIVE' ? 'Desactivar' : 'Activar') + ' cámara ' + camera.technicalReference}>
                      {camera.status === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                    </Button>}
                    {!scope && <ArchiveButton label={'cámara ' + camera.technicalReference} disabled={records.busy} onConfirm={() => archive(camera)} />}
                    <ArchiveButton action="delete" label={'cámara ' + camera.technicalReference} disabled={records.busy}
                      blocked={camera.status === 'ACTIVE' ? 'Desactiva la cámara antes de eliminarla.'
                        : scope?.enabled ? 'Desactiva el plano antes de eliminar la cámara.' : undefined}
                      onConfirm={() => remove(camera)} />
                  </>}
                </div>
              </li>
            ))}
          </ul>
          {canEdit && videoCamera && <>
            <h3>Vídeo pregrabado de {videoCamera.technicalReference}</h3>
            <form className="compact-form" onSubmit={event => {
              event.preventDefault();
              void saveVideo(reference.trim());
            }}>
              <Field label="Referencia del vídeo">
                <input required maxLength={255} disabled={records.busy} value={reference}
                  onChange={event => setReference(event.target.value)} />
              </Field>
              <div className="facility-actions">
                <Button type="submit" disabled={records.busy || !reference.trim() || reference.trim() === videoCamera.videoReference}>Guardar vídeo</Button>
                {videoCamera.videoReference && <ArchiveButton action="delete" verb="Retirar vídeo"
                  label={'de ' + videoCamera.technicalReference} disabled={records.busy} onConfirm={() => void saveVideo(null)} />}
                <Button variant="secondary" disabled={records.busy} onClick={() => setVideoCamera(undefined)}>Cancelar</Button>
              </div>
            </form>
          </>}
          {canEdit && scope && <>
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
