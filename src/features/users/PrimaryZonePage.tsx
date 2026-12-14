import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import type { ZonesPort } from '../zones/zones.ts';
import type { PrimaryZonesPort } from './users.ts';

function Assignment({ officerId, api, zones, onExpired }: {
  officerId: string; api: PrimaryZonesPort; zones: ZonesPort; onExpired: () => void;
}) {
  const load = useCallback(async () => {
    const [zoneId, availableZones] = await Promise.all([api.get(officerId), zones.list()]);
    return { zoneId, availableZones };
  }, [api, officerId, zones]);
  const records = useRecords(load, onExpired);
  const [selected, setSelected] = useState<string>();

  async function save(zoneId: string | null) {
    if (records.busy) return;
    if (await records.save(
      () => zoneId ? api.assign(officerId, zoneId) : api.remove(officerId),
      (data) => ({ ...data, zoneId }),
      zoneId ? 'Zona principal guardada.' : 'Zona principal retirada.',
      'El efectivo o su asignación ha cambiado. Selecciona de nuevo el efectivo.',
    )) setSelected(undefined);
  }

  const { zoneId, availableZones } = records.data ?? { zoneId: null, availableZones: [] };
  const current = availableZones.find(({ id }) => id === zoneId);
  const choice = selected ?? current?.id ?? '';

  return (
    <Panel>
      {records.loading && <p role="status">Consultando zona principal…</p>}
      {records.loadError && <p role="alert">No se pudo consultar la asignación. Comprueba el efectivo seleccionado.{' '}
        <Button variant="secondary" onClick={records.reload}>Reintentar</Button>
      </p>}
      {records.error && <p role="alert">{records.error}</p>}
      {records.notice && <p role="status">{records.notice}</p>}
      {!records.loading && !records.loadError && records.data && (
      <>
        <p>Asignación actual: {current?.name ?? (zoneId ? `Zona ${zoneId}` : 'Sin zona principal')}</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          void save(choice);
        }}>
          <Field label="Nueva zona principal">
            <select required disabled={records.busy} value={choice} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Selecciona una zona</option>
              {availableZones.map((zone) => <option key={zone.id} value={zone.id}>
                {zone.name}{zone.status === 'INACTIVE' ? ' (inactiva)' : ''}
              </option>)}
            </select>
          </Field>
          <div className="facility-actions">
            <Button type="submit" disabled={records.busy || !choice || choice === zoneId}>{zoneId ? 'Cambiar zona' : 'Asignar zona'}</Button>
            {zoneId && <Button variant="secondary" disabled={records.busy} onClick={() => void save(null)}>Retirar zona</Button>}
          </div>
        </form>
      </>
      )}
    </Panel>
  );
}

function OfficerSelect({ api, onSelect, onExpired }: {
  api: PrimaryZonesPort; onSelect: (id: string) => void; onExpired: () => void;
}) {
  const records = useRecords(api.listOfficers, onExpired);
  const officers = records.data ?? [];
  if (records.loading) return <p role="status">Cargando efectivos…</p>;
  if (records.loadError) return <p role="alert">No se pudieron cargar los efectivos.{' '}
    <Button variant="secondary" onClick={records.reload}>Reintentar</Button>
  </p>;
  if (!officers.length) return <p>No hay efectivos activos.</p>;
  return <Field label="Efectivo">
    <select defaultValue="" onChange={(event) => onSelect(event.target.value)}>
      <option value="">Selecciona un efectivo</option>
      {officers.map(({ id, name }) => <option key={id} value={id}>
        {officers.some((other) => other.id !== id && other.name === name) ? `${name} · ${id}` : name}
      </option>)}
    </select>
  </Field>;
}

export function PrimaryZonePage({ api, zones, onExpired }: {
  api: PrimaryZonesPort; zones: ZonesPort; onExpired: () => void;
}) {
  const [officerId, setOfficerId] = useState('');

  return (
    <Panel>
      <h2>Zona principal de efectivos</h2>
      <OfficerSelect api={api} onSelect={setOfficerId} onExpired={onExpired} />
      {officerId && <Assignment key={officerId} officerId={officerId} api={api} zones={zones} onExpired={onExpired} />}
    </Panel>
  );
}
