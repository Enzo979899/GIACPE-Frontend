import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import type { FloorPlansPort } from '../console/floorPlans.ts';
import type { FloorAssignmentsPort } from './users.ts';

function Assignment({ officerId, api, plans, onExpired, setSaving }: {
  setSaving: (saving: boolean) => void;
  officerId: string; api: FloorAssignmentsPort; plans: FloorPlansPort; onExpired: () => void;
}) {
  const load = useCallback(async () => {
    const [floorId, floors] = await Promise.all([api.get(officerId), plans.floors()]);
    return { floorId, floors };
  }, [api, officerId, plans]);
  const records = useRecords(load, onExpired);
  const [selected, setSelected] = useState<string>();

  async function save(floorId: string | null) {
    if (records.busy) return;
    setSaving(true);
    if (await records.save(
      () => floorId ? api.assign(officerId, floorId) : api.remove(officerId),
      (data) => ({ ...data, floorId }),
      floorId ? 'Planta guardada.' : 'Planta retirada.',
      'Solo puedes asignar plantas a efectivos activos. Actualiza la lista.',
    )) setSelected(undefined);
    setSaving(false);
  }

  const { floorId, floors } = records.data ?? { floorId: null, floors: [] };
  const current = floors.find(({ id }) => id === floorId);
  const choice = selected ?? current?.id ?? '';

  return (
    <Panel>
      {records.loading && <p role="status">Consultando planta…</p>}
      {records.loadError && <p role="alert">No se pudo consultar la asignación. Comprueba el efectivo seleccionado.{' '}
        <Button variant="secondary" onClick={records.reload}>Reintentar</Button>
      </p>}
      {records.error && <p role="alert">{records.error}</p>}
      {records.notice && <p role="status">{records.notice}</p>}
      {!records.loading && !records.loadError && records.data && (
      <>
        <p>Asignación actual: {current?.name ?? (floorId ? `Planta ${floorId}` : 'Sin planta')}</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          void save(choice);
        }}>
          <Field label="Nueva planta">
            <select required disabled={records.busy} value={choice} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Selecciona una planta</option>
              {floors.map((floor) => <option key={floor.id} value={floor.id}>
                {floor.name}{!floor.enabled ? ' (sin plano activo)' : ''}
              </option>)}
            </select>
          </Field>
          <div className="facility-actions">
            <Button type="submit" disabled={records.busy || !choice || choice === floorId}>{floorId ? 'Cambiar planta' : 'Asignar planta'}</Button>
            {floorId && <Button variant="secondary" disabled={records.busy} onClick={() => void save(null)}>Retirar planta</Button>}
          </div>
        </form>
      </>
      )}
    </Panel>
  );
}

function OfficerSelect({ api, onSelect, onExpired }: {
  api: FloorAssignmentsPort; onSelect: (id: string) => void; onExpired: () => void;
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

export function FloorAssignmentsPage({ api, plans, onExpired }: {
  api: FloorAssignmentsPort; plans: FloorPlansPort; onExpired: () => void;
}) {
  const [officerId, setOfficerId] = useState('');
  const [saving, setSaving] = useState(false);

  return (
    <Panel>
      <h2>Asignación de efectivos a plantas</h2>
      <fieldset className="min-w-0" disabled={saving}>
        <OfficerSelect api={api} onSelect={setOfficerId} onExpired={onExpired} />
      </fieldset>
      {officerId && <Assignment setSaving={setSaving} key={officerId} officerId={officerId} api={api} plans={plans} onExpired={onExpired} />}
    </Panel>
  );
}
