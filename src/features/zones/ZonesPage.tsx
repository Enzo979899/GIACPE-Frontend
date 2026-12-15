import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Zone, ZonesPort } from './zones.ts';
import { useRecords } from '../../shared/useRecords.ts';

export function ZonesPage({ api, canEdit, onExpired }: {
  api: ZonesPort; canEdit: boolean; onExpired: () => void;
}) {
  const records = useRecords(api.list, onExpired);
  const [editing, setEditing] = useState<Zone | null>(null);
  const [name, setName] = useState('');

  function select(zone: Zone | null) {
    setEditing(zone);
    setName(zone?.name ?? '');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || name.length > 255 || records.busy) return;
    if (await records.save(
      () => editing ? api.rename(editing.id, trimmed) : api.create(trimmed),
      (zones, saved) => editing ? zones.map((zone) => zone.id === saved.id ? saved : zone) : [...zones, saved],
      editing ? 'Zona actualizada.' : 'Zona creada.',
      'No se pudo guardar la zona porque los datos entran en conflicto.',
    )) select(null);
  }

  async function deactivate(zone: Zone) {
    const saved = await records.save(
      () => api.deactivate(zone.id),
      (zones) => zones.map((item) => item.id === zone.id ? { ...item, status: 'INACTIVE' } : item),
      'Zona desactivada.',
      'Desactiva o reasigna las cámaras activas de esta zona antes de desactivarla.',
    );
    if (saved && editing?.id === zone.id) select(null);
  }

  return (
    <Panel>
      <h2>Zonas</h2>
      {records.loading && <p role="status">Cargando zonas…</p>}
      {records.loadError && <p role="alert">No se pudieron cargar las zonas. <Button variant="secondary" onClick={records.reload}>Reintentar</Button></p>}
      {records.error && <p role="alert">{records.error}</p>}
      {records.notice && <p role="status">{records.notice}</p>}
      {!records.loading && !records.loadError && records.data && (
        <>
          {records.data.length === 0 && <p>No hay zonas registradas.</p>}
          <ul className="facility-list">
            {records.data.map((zone) => (
              <li key={zone.id}>
                <div><strong>{zone.name}</strong> · {zone.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}
                </div>
                {canEdit && <div className="facility-actions">
                  <Button variant="secondary" disabled={records.busy} onClick={() => select(zone)} aria-label={'Editar zona ' + zone.name}>Editar</Button>
                  {zone.status === 'ACTIVE' && <Button variant="danger" disabled={records.busy} onClick={() => void deactivate(zone)} aria-label={'Desactivar zona ' + zone.name}>Desactivar</Button>}
                </div>}
              </li>
            ))}
          </ul>
          {canEdit && <>
            <h3>{editing ? 'Editar zona' : 'Nueva zona'}</h3>
            <form onSubmit={submit}>
              <Field label="Nombre">
                <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={255} disabled={records.busy} />
              </Field>
              <div className="facility-actions">
                <Button type="submit" disabled={records.busy || !name.trim()}>{editing ? 'Guardar cambios' : 'Crear zona'}</Button>
                {editing && <Button variant="secondary" disabled={records.busy} onClick={() => select(null)}>Cancelar</Button>}
              </div>
            </form>
          </>}
        </>
      )}
    </Panel>
  );
}
