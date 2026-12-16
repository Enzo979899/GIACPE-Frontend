import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import type { Camera, CameraInput, CamerasPort } from './cameras.ts';
import { useRecords } from '../../shared/useRecords.ts';

const emptyInput: CameraInput = { technicalReference: '', status: 'ACTIVE' };

export function CamerasPage({ api, canEdit, onExpired }: {
  api: CamerasPort; canEdit: boolean; onExpired: () => void;
}) {
  const records = useRecords(api.list, onExpired);
  const [editing, setEditing] = useState<string | null>(null);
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
      if (editing === camera.id) select(null);
    }
  }

  async function archive(camera: Camera) {
    if (await records.save(() => api.archive(camera.id), data => data, 'Cámara archivada.', tracking)) {
      if (editing === camera.id || videoCamera?.id === camera.id) select(null);
      records.reload();
    }
  }

  function select(camera: Camera | null) {
    setVideoCamera(undefined);
    setEditing(camera?.id ?? null);
    setInput(camera ? {
      technicalReference: camera.technicalReference, status: camera.status,
    } : emptyInput);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || records.busy) return;
    const payload = { ...input, technicalReference: input.technicalReference.trim() };
    if (await records.save(
      () => editing ? api.update(editing, payload) : api.create(payload),
      (data, saved) => editing ? replace(data, saved) : [...data, saved],
      editing ? 'Cámara actualizada.' : 'Cámara creada.',
      'La referencia técnica ya existe.',
    )) select(null);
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
      <h2>Cámaras</h2>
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
                <p className="text-sm text-muted wrap-anywhere">Vídeo: {camera.videoReference ?? 'Sin asociar'}</p>
                </div>
                {canEdit && <div className="facility-actions">
                  <Button variant="secondary" disabled={records.busy} onClick={() => select(camera)} aria-label={'Editar cámara ' + camera.technicalReference}>Editar</Button>
                  <Button variant="secondary" disabled={records.busy} onClick={() => {
                    select(null);
                    setVideoCamera(camera);
                    setReference(camera.videoReference ?? '');
                  }} aria-label={'Configurar vídeo de ' + camera.technicalReference}>Configurar vídeo</Button>
                  <Button variant="secondary" disabled={records.busy} onClick={() => changeStatus(camera)}
                    aria-label={(camera.status === 'ACTIVE' ? 'Desactivar' : 'Activar') + ' cámara ' + camera.technicalReference}>
                    {camera.status === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                  </Button>
                  <ArchiveButton label={'cámara ' + camera.technicalReference} disabled={records.busy} onConfirm={() => archive(camera)} />
                </div>}
              </li>
            ))}
          </ul>
          {canEdit && videoCamera && <>
            <h3>Vídeo pregrabado de {videoCamera.technicalReference}</h3>
            <form onSubmit={event => {
              event.preventDefault();
              void saveVideo(reference.trim());
            }}>
              <Field label="Referencia del vídeo">
                <input required maxLength={255} disabled={records.busy} value={reference}
                  onChange={event => setReference(event.target.value)} />
              </Field>
              <div className="facility-actions">
                <Button type="submit" disabled={records.busy || !reference.trim() || reference.trim() === videoCamera.videoReference}>Guardar vídeo</Button>
                {videoCamera.videoReference && <Button variant="danger" disabled={records.busy} onClick={() => void saveVideo(null)}>Retirar vídeo</Button>}
                <Button variant="secondary" disabled={records.busy} onClick={() => select(null)}>Cancelar</Button>
              </div>
            </form>
          </>}
          {canEdit && !videoCamera && <>
            <h3>{editing ? 'Editar cámara' : 'Nueva cámara'}</h3>
            <form onSubmit={submit}>
              <Field label="Referencia técnica">
                <input value={input.technicalReference} onChange={(event) => setInput({ ...input, technicalReference: event.target.value })} required maxLength={255} disabled={records.busy} />
              </Field>
              {!editing && <Field label="Estado">
                <select value={input.status} disabled={records.busy} onChange={event =>
                  setInput({ ...input, status: event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE' })}>
                  <option value="ACTIVE">Activa</option>
                  <option value="INACTIVE">Inactiva</option>
                </select>
              </Field>}
              <div className="facility-actions">
                <Button type="submit" disabled={records.busy || !valid}>{editing ? 'Guardar cambios' : 'Crear cámara'}</Button>
                {editing && <Button variant="secondary" disabled={records.busy} onClick={() => select(null)}>Cancelar</Button>}
              </div>
            </form>
          </>}
        </>
      )}
    </Panel>
  );
}
