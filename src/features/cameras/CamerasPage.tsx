import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import type { ZonesPort } from '../zones/zones.ts';
import type { Camera, CameraInput, CamerasPort } from './cameras.ts';
import { useRecords } from '../../shared/useRecords.ts';

const emptyInput: CameraInput = { technicalReference: '', status: 'ACTIVE', zoneId: null };

export function CamerasPage({ api, zonesApi, canEdit, onExpired }: {
  api: CamerasPort; zonesApi: ZonesPort; canEdit: boolean; onExpired: () => void;
}) {
  const load = useCallback(async () => {
    const [cameras, zones] = await Promise.all([api.list(), zonesApi.list()]);
    return { cameras, zones };
  }, [api, zonesApi]);
  const records = useRecords(load, onExpired);
  const [editing, setEditing] = useState<string | null>(null);
  const [input, setInput] = useState<CameraInput>(emptyInput);
  const [videoCamera, setVideoCamera] = useState<Camera>();
  const [reference, setReference] = useState('');
  const zones = records.data?.zones ?? [];
  const active = input.status === 'ACTIVE';
  const valid = Boolean(input.technicalReference.trim()) && input.technicalReference.length <= 255
    && (!active || zones.some((zone) => zone.id === input.zoneId && zone.status === 'ACTIVE'));

  function select(camera: Camera | null) {
    setVideoCamera(undefined);
    setEditing(camera?.id ?? null);
    setInput(camera ? {
      technicalReference: camera.technicalReference, status: camera.status, zoneId: camera.zoneId,
    } : emptyInput);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || records.busy) return;
    const payload = { ...input, technicalReference: input.technicalReference.trim() };
    if (await records.save(
      () => editing ? api.update(editing, payload) : api.create(payload),
      (data, saved) => ({
        ...data,
        cameras: editing ? data.cameras.map((camera) => camera.id === saved.id ? saved : camera) : [...data.cameras, saved],
      }),
      editing ? 'Cámara actualizada.' : 'Cámara creada.',
      !active && records.data?.cameras.some(camera => camera.id === editing && camera.status === 'ACTIVE')
        ? 'No se pudo desactivar. Comprueba si hay seguimiento de detección activo o una referencia técnica duplicada.'
        : 'La referencia técnica ya existe o la zona seleccionada ha dejado de estar activa.',
    )) select(null);
  }

  async function saveVideo(value: string | null) {
    if (!videoCamera || records.busy || value === '') return;
    if (await records.save(
      () => api.configureVideo(videoCamera.id, value),
      (data, saved) => ({
        ...data,
        cameras: data.cameras.map(camera => camera.id === saved.id ? saved : camera),
      }),
      value === null ? 'Vídeo retirado.' : 'Vídeo asociado.',
      'Comprueba que la cámara activa sigue asociada a una zona activa.',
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
          {records.data.cameras.length === 0 && <p>No hay cámaras registradas.</p>}
          <ul className="facility-list">
            {records.data.cameras.map((camera) => (
              <li key={camera.id}>
                <div><strong>{camera.technicalReference}</strong> · {camera.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}
                {' · '}{camera.zoneId ? zones.find((zone) => zone.id === camera.zoneId)?.name ?? 'Zona desconocida' : 'Sin zona'}
                <p className="text-sm text-muted wrap-anywhere">Vídeo: {camera.videoReference ?? 'Sin asociar'}</p>
                </div>
                {canEdit && <div className="facility-actions">
                  <Button variant="secondary" disabled={records.busy} onClick={() => select(camera)} aria-label={'Editar cámara ' + camera.technicalReference}>Editar</Button>
                  <Button variant="secondary" disabled={records.busy} onClick={() => {
                    select(null);
                    setVideoCamera(camera);
                    setReference(camera.videoReference ?? '');
                  }} aria-label={'Configurar vídeo de ' + camera.technicalReference}>Configurar vídeo</Button>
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
              <Field label="Estado">
                <select value={input.status} disabled={records.busy} onChange={(event) => {
                  const status = event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';
                  const zoneId = status === 'ACTIVE' && !zones.some((zone) => zone.id === input.zoneId && zone.status === 'ACTIVE')
                    ? null : input.zoneId;
                  setInput({ ...input, status, zoneId });
                }}>
                  <option value="ACTIVE">Activa</option>
                  <option value="INACTIVE">Inactiva</option>
                </select>
              </Field>
              <Field label="Zona">
                <select value={input.zoneId ?? ''} required={active} disabled={records.busy} onChange={(event) => setInput({ ...input, zoneId: event.target.value || null })}>
                  <option value="">{active ? 'Selecciona una zona activa' : 'Sin zona'}</option>
                  {zones.filter((zone) => !active || zone.status === 'ACTIVE' || zone.id === input.zoneId).map((zone) => (
                    <option key={zone.id} value={zone.id} disabled={active && zone.status !== 'ACTIVE'}>
                      {zone.name}{zone.status === 'INACTIVE' ? ' (inactiva)' : ''}
                    </option>
                  ))}
                </select>
              </Field>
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
