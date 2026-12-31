import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { EmptyState, MasterDetail, StatusBadge, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import type { FloorPlansPort } from '../console/floorPlans.ts';
import type { FloorAssignmentsPort } from './users.ts';

export function FloorAssignmentsPage({ api, plans, onExpired }: {
  api: FloorAssignmentsPort; plans: FloorPlansPort; onExpired: () => void;
}) {
  const load = useCallback(async () => {
    const [officers, floors] = await Promise.all([api.listOfficers(), plans.floors()]);
    return { officers, floors };
  }, [api, plans]);
  const records = useRecords(load, onExpired);
  const [params, setParams] = useSearchParams();
  const scope = params.get('planta') ?? '';
  const [selected, select] = useState('');
  const [lastSaved, setLastSaved] = useState('');
  const [query, search] = useState('');
  const { officers = [], floors = [] } = records.data ?? {};
  const names = new Map(floors.map(floor => [floor.id, floor.name]));
  const counts = new Map<string, number>();
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  for (const officer of officers) {
    const key = officer.floorId ?? 'sin';
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (seen.has(officer.name)) duplicates.add(officer.name);
    seen.add(officer.name);
  }
  const visible = officers.filter(o => (!scope || (o.floorId ?? 'sin') === scope) &&
    o.name.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
  const officer = visible.find(o => o.id === (selected || lastSaved)) ?? visible[0];
  const floorName = (id: string | null) => id ? names.get(id) ?? 'Planta no disponible' : 'Sin planta';
  const disabled = records.busy || records.loading;
  function filter(id: string) {
    select('');
    setLastSaved('');
    setParams(id ? { planta: id } : {}, { replace: true });
  }
  async function save(id: string, name: string, floorId: string | null) {
    if (disabled) return;
    const saved = await records.save(
      () => floorId ? api.assign(id, floorId) : api.remove(id),
      data => ({ ...data, officers: data.officers.map(o => o.id === id ? { ...o, floorId } : o) }),
      name + ' · ' + (floorId ? 'Planta guardada: ' + floorName(floorId) + '.' : 'Planta retirada.'),
      'Solo puedes asignar plantas a efectivos activos. Actualiza la lista.',
    );
    if (!saved) return;
    if (scope && (floorId ?? 'sin') !== scope && visible.length === 1) filter('');
    else select('');
    setLastSaved(id);
  }
  return <div className="space-y-4">
    <WorkspaceHeader title="Asignaciones" disabled={disabled} refresh={records.reload} />
    {records.loading && <p role="status">Cargando efectivos y plantas…</p>}
    {records.loadError && <p role="alert">No se pudieron cargar los efectivos y las plantas. <Button variant="secondary" onClick={records.reload}>Reintentar</Button></p>}
    {records.notice && <p role="status" className="text-mint">{records.notice}</p>}
    {records.data && !records.loadError && <>
      <SummaryFilters label="Filtrar efectivos" disabled={disabled} value={scope} onChange={filter} options={[
        { id: '', label: 'Todos', count: officers.length },
        { id: 'sin', label: 'Sin planta', count: counts.get('sin') ?? 0 },
        ...floors.map(f => ({ id: f.id, label: f.name, count: counts.get(f.id) ?? 0 })),
      ]} />
      {records.error && <p role="alert">{records.error}</p>}
      <MasterDetail active={officer?.id === selected ? selected : undefined} busy={disabled}
        back="Volver a efectivos" close={() => select('')} placeholder="Selecciona un efectivo para gestionar su planta."
        list={<>
          <h3>Efectivos activos · {visible.length}</h3>
          <div className="border-b border-line p-3">
            <input type="search" aria-label="Buscar efectivo" placeholder="Buscar por nombre" value={query} disabled={disabled}
              onChange={event => { search(event.target.value); select(''); }} />
          </div>
          {!visible.length && <EmptyState>{officers.length ? 'Sin efectivos para estos filtros.' : 'No hay efectivos activos.'}</EmptyState>}
          <ul>{visible.map(o => <li key={o.id}>
            <button type="button" className="directory-row" data-row={o.id} aria-pressed={o.id === officer?.id}
              disabled={disabled} onClick={() => select(o.id)}>
              <span><strong>{o.name}</strong>{duplicates.has(o.name) && <small>{o.id}</small>}</span>
              <StatusBadge tone={o.floorId ? 'neutral' : 'warning'}>{floorName(o.floorId)}</StatusBadge>
            </button>
          </li>)}</ul>
        </>}>
        {officer && <div className="space-y-5" key={officer.id + ':' + officer.floorId}>
          <div><h3 className="text-xl">{officer.name}</h3>
            {duplicates.has(officer.name) && <p className="text-sm text-muted">{officer.id}</p>}
            <p className="text-muted">Asignación actual: {floorName(officer.floorId)}</p>
          </div>
          {!floors.length && <p>No hay plantas registradas.</p>}
          <Assignment current={officer.floorId} floors={floors} disabled={disabled}
            submit={id => void save(officer.id, officer.name, id)} />
        </div>}
      </MasterDetail>
    </>}
  </div>;
}

function Assignment({ current, floors, disabled, submit }: {
  current: string | null; floors: Awaited<ReturnType<FloorPlansPort['floors']>>;
  disabled: boolean; submit: (floorId: string | null) => void;
}) {
  const [choice, setChoice] = useState(current ?? '');
  return <form className="max-w-md" onSubmit={event => {
    event.preventDefault();
    if (choice && choice !== current) submit(choice);
  }}>
    <Field label="Nueva planta">
      <select required disabled={disabled} value={choice} onChange={event => setChoice(event.target.value)}>
        <option value="">Selecciona una planta</option>
        {floors.map(floor => <option key={floor.id} value={floor.id}>
          {floor.name}{!floor.enabled ? ' (sin plano activo)' : ''}
        </option>)}
      </select>
    </Field>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={disabled || !choice || choice === current}>{current ? 'Cambiar planta' : 'Asignar planta'}</Button>
      {current && <Button variant="secondary" disabled={disabled} onClick={() => submit(null)}>Retirar planta</Button>}
    </div>
  </form>;
}
