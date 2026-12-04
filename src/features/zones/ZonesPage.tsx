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
    <section>
      <h2>Zonas</h2>
      {records.loading && <p role="status">Cargando zonas…</p>}
      {records.loadError && <p role="alert">No se pudieron cargar las zonas. <button onClick={records.reload}>Reintentar</button></p>}
      {records.error && <p role="alert">{records.error}</p>}
      {records.notice && <p role="status">{records.notice}</p>}
      {!records.loading && !records.loadError && records.data && (
        <>
          {records.data.length === 0 && <p>No hay zonas registradas.</p>}
          <ul className="facility-list">
            {records.data.map((zone) => (
              <li key={zone.id}>
                <strong>{zone.name}</strong> · {zone.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}
                {canEdit && <div className="facility-actions">
                  <button disabled={records.busy} onClick={() => select(zone)} aria-label={'Editar zona ' + zone.name}>Editar</button>
                  {zone.status === 'ACTIVE' && <button disabled={records.busy} onClick={() => void deactivate(zone)} aria-label={'Desactivar zona ' + zone.name}>Desactivar</button>}
                </div>}
              </li>
            ))}
          </ul>
          {canEdit && <>
            <h3>{editing ? 'Editar zona' : 'Nueva zona'}</h3>
            <form onSubmit={submit}>
              <label>Nombre <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={255} disabled={records.busy} /></label>
              <div className="facility-actions">
                <button disabled={records.busy || !name.trim()}>{editing ? 'Guardar cambios' : 'Crear zona'}</button>
                {editing && <button type="button" disabled={records.busy} onClick={() => select(null)}>Cancelar</button>}
              </div>
            </form>
          </>}
        </>
      )}
    </section>
  );
}
