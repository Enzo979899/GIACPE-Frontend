import { Link, useSearchParams } from 'react-router';
import { SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import { useCallback, useState } from 'react';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { Floor, FloorPlansPort } from './floorPlans.ts';

export function FloorsPage({ api, canEdit, onExpired }: {
  api: FloorPlansPort; canEdit: boolean; onExpired: () => void;
}) {
  const load = useCallback(() => Promise.all([api.floors(), api.list()]), [api]);
  const records = useRecords(load, onExpired);
  const [floors = [], plans = []] = records.data ?? [];
  const [name, setName] = useState('');
  const [params, setParams] = useSearchParams();
  const filter = params.get('estado') ?? '';
  const setFilter = (value: string) => setParams(value ? { estado: value } : {}, { replace: true });
  const active = floors.filter(floor => floor.enabled);
  const missing = floors.filter(floor => !floor.planId);
  const visible = filter === 'active' ? active : filter === 'missing' ? missing : floors;
  const disabled = records.busy || records.loading;
  async function create() {
    if (!name.trim() || disabled) return;
    if (await records.save(() => api.createFloor(name.trim()), data => data,
      'Planta creada. Publica un plano para activarla.', 'Comprueba el nombre de la planta.')) {
      setName('');
      setFilter('');
      records.reload();
    }
  }

  async function remove(floor: Floor) {
    if (await records.save(() => api.deleteFloor(floor.id), data => data, 'Planta eliminada.',
      floor.enabled ? 'Desactiva el plano antes de eliminar la planta.'
        : 'Reasigna a los efectivos o retira su asignación antes de eliminar la planta.')) records.reload();
  }

  return <div className="space-y-4">
    <WorkspaceHeader title="Plantas" refresh={records.reload} disabled={disabled} />
    {records.loading && <p role="status">Cargando plantas…</p>}
    {records.loadError && <p role="alert">No se pudieron consultar las plantas y sus planos.</p>}
    {records.notice && <p role="status">{records.notice}</p>}
    {records.error && <p role="alert">{records.error}</p>}
    {!records.loading && !records.loadError && <>
      <SummaryFilters label="Estado de plantas" value={filter} onChange={setFilter} options={[
        { id: '', label: 'Todas', count: floors.length },
        { id: 'active', label: 'Activas', count: active.length },
        { id: 'missing', label: 'Sin plano', count: missing.length },
      ]} />
      {canEdit && <form className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-4" onSubmit={event => { event.preventDefault(); void create(); }}>
        <Field label="Nombre de la planta">
          <input value={name} onChange={event => setName(event.target.value)} disabled={disabled} required maxLength={150} />
        </Field>
        <Button type="submit" disabled={!name.trim() || disabled}>Guardar planta</Button>
      </form>}
      {!floors.length && <p>No hay plantas registradas.</p>}
      {!!floors.length && !visible.length && <p>Sin plantas para este filtro.</p>}
      <ul className="facility-list">
        {visible.map(floor => <li key={floor.id} className="flex flex-wrap items-center justify-between gap-3 bg-surface">
          <div>
            <strong>{floor.name}</strong> · {floor.enabled ? 'Activa' : 'Inactiva'}
            <p className="text-sm text-muted">{plans.find(plan => plan.id === floor.planId)?.name ?? 'Sin plano'}</p>
          </div>
          <div className="facility-actions">
            {floor.planId && <Link className="console-back" to={'/planos?plano=' + encodeURIComponent(floor.planId)}>Ver plano</Link>}
            <Link className="console-back" to={'/asignaciones?planta=' + encodeURIComponent(floor.id)}>Ver efectivos</Link>
            {canEdit && <ArchiveButton action="delete" label={'planta ' + floor.name} disabled={disabled}
              blocked={floor.enabled ? 'Desactiva el plano asignado antes de eliminar la planta.' : undefined}
              onConfirm={() => remove(floor)} />}
          </div>
        </li>)}
      </ul>
    </>}
  </div>;
}
