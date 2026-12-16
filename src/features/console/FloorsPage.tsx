import { useCallback, useState } from 'react';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { Floor, FloorPlansPort } from './floorPlans.ts';

export function FloorsPage({ api, canEdit, onExpired }: {
  api: FloorPlansPort; canEdit: boolean; onExpired: () => void;
}) {
  const load = useCallback(() => Promise.all([api.floors(), api.list()]), [api]);
  const records = useRecords(load, onExpired);
  const [floors = [], plans = []] = records.data ?? [];
  const [name, setName] = useState('');
  const disabled = records.busy || records.loading;
  async function create() {
    if (!name.trim() || disabled) return;
    if (await records.save(() => api.createFloor(name.trim()), data => data,
      'Planta creada. Publica un plano para activarla.', 'Comprueba el nombre de la planta.')) {
      setName('');
      records.reload();
    }
  }

  async function archive(floor: Floor) {
    if (await records.save(() => api.archiveFloor(floor.id), data => data, 'Planta archivada.',
      floor.enabled ? 'Desactiva el plano antes de archivar la planta.'
        : 'Reasigna a los efectivos o retira su asignación antes de archivar la planta.')) records.reload();
  }

  return <Panel>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>Plantas</h2>
      <Button variant="secondary" disabled={disabled} onClick={records.reload}>Actualizar lista</Button>
    </div>
    {records.loading && <p role="status">Cargando plantas…</p>}
    {records.loadError && <p role="alert">No se pudieron consultar las plantas y sus planos.</p>}
    {records.notice && <p role="status">{records.notice}</p>}
    {records.error && <p role="alert">{records.error}</p>}
    {!records.loading && !records.loadError && <>
      {!floors.length && <p>No hay plantas registradas.</p>}
      <ul className="facility-list">
        {floors.map(floor => <li key={floor.id}>
          <div>
            <strong>{floor.name}</strong> · {floor.enabled ? 'Activa' : 'Inactiva'}
            <p className="text-sm text-muted">{plans.find(plan => plan.id === floor.planId)?.name ?? 'Sin plano'}</p>
          </div>
          {canEdit && <div className="facility-actions">
            <ArchiveButton label={'planta ' + floor.name} disabled={disabled} onConfirm={() => archive(floor)} />
          </div>}
        </li>)}
      </ul>
      {canEdit && <form onSubmit={event => { event.preventDefault(); void create(); }}>
        <h3>Crear planta</h3>
        <Field label="Nombre de la planta">
          <input value={name} onChange={event => setName(event.target.value)} disabled={disabled} required maxLength={150} />
        </Field>
        <Button type="submit" disabled={!name.trim() || disabled}>Guardar planta</Button>
      </form>}
    </>}
  </Panel>;
}
