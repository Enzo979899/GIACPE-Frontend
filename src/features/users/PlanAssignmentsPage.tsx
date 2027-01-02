import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { EmptyState, MasterDetail, StatusBadge, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import type { PlanSummary, PlansPort } from '../console/plans.ts';
import type { PlanAssignmentsPort } from './users.ts';

export function PlanAssignmentsPage({ api, plans, onExpired }: {
  api: PlanAssignmentsPort; plans: PlansPort; onExpired: () => void;
}) {
  const load = useCallback(async () => {
    const [officers, available] = await Promise.all([api.listOfficers(), plans.list()]);
    return { officers, available };
  }, [api, plans]);
  const records = useRecords(load, onExpired);
  const [params, setParams] = useSearchParams();
  const scope = params.get('plano') ?? '';
  const [selected, select] = useState('');
  const [lastSaved, setLastSaved] = useState('');
  const [query, search] = useState('');
  const { officers = [], available = [] } = records.data ?? {};
  const names = new Map(available.map(plan => [plan.id, plan.name]));
  const proposed = params.get('asignar') ?? '';
  const proposal = names.has(proposed) ? proposed : '';
  const counts = new Map<string, number>();
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  for (const officer of officers) {
    const key = officer.planId ?? 'sin';
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (seen.has(officer.name)) duplicates.add(officer.name);
    seen.add(officer.name);
  }
  const visible = officers.filter(o => (!scope || (o.planId ?? 'sin') === scope) &&
    o.name.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
  const officer = visible.find(o => o.id === (selected || lastSaved)) ?? visible[0];
  const planName = (id: string | null) => id ? names.get(id) ?? 'Plano no disponible' : 'Sin plano';
  const disabled = records.busy || records.loading;
  function filter(id: string) {
    select('');
    setLastSaved('');
    setParams({ ...(id && { plano: id }), ...(proposal && { asignar: proposal }) }, { replace: true });
  }
  async function save(id: string, name: string, planId: string | null) {
    if (disabled) return;
    const saved = await records.save(
      () => planId ? api.assign(id, planId) : api.remove(id),
      data => ({ ...data, officers: data.officers.map(o => o.id === id ? { ...o, planId } : o) }),
      name + ' · ' + (planId ? 'Plano guardado: ' + planName(planId) + '.' : 'Plano retirado.'),
      'Solo puedes asignar planos a efectivos activos. Actualiza la lista.',
    );
    if (!saved) return;
    const reset = scope && (planId ?? 'sin') !== scope && visible.length === 1;
    if (reset || proposed) setParams(scope && !reset ? { plano: scope } : {}, { replace: true });
    select('');
    setLastSaved(id);
  }
  return <div className="work-page space-y-4">
    <WorkspaceHeader title="Asignaciones" disabled={disabled} refresh={records.reload} />
    {records.loading && <p role="status">Cargando efectivos y planos…</p>}
    {records.loadError && <p role="alert">No se pudieron cargar los efectivos y los planos. <Button variant="secondary" onClick={records.reload}>Reintentar</Button></p>}
    {records.notice && <p role="status" className="text-mint">{records.notice}</p>}
    {records.data && !records.loadError && <>
      <SummaryFilters horizontal label="Filtrar efectivos" disabled={disabled} value={scope} onChange={filter} options={[
        { id: '', label: 'Todos', count: officers.length },
        { id: 'sin', label: 'Sin plano', count: counts.get('sin') ?? 0 },
        ...available.map(f => ({ id: f.id, label: f.name, count: counts.get(f.id) ?? 0 })),
      ]} />
      {records.error && <p role="alert">{records.error}</p>}
      <MasterDetail active={officer?.id === selected ? selected : undefined} busy={disabled}
        back="Volver a efectivos" close={() => select('')} placeholder="Selecciona un efectivo para gestionar su plano."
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
              <StatusBadge tone={o.planId ? 'neutral' : 'warning'}>{planName(o.planId)}</StatusBadge>
            </button>
          </li>)}</ul>
        </>}>
        {officer && <div className="space-y-5" key={officer.id + ':' + officer.planId + ':' + proposal}>
          <div><h3 className="text-xl">{officer.name}</h3>
            {duplicates.has(officer.name) && <p className="text-sm text-muted">{officer.id}</p>}
            <p className="text-muted">Asignación actual: {planName(officer.planId)}</p>
          </div>
          {!available.length && <p>No hay planos registrados.</p>}
          <Assignment proposal={proposal} current={officer.planId} available={available} disabled={disabled}
            submit={id => void save(officer.id, officer.name, id)} />
        </div>}
      </MasterDetail>
    </>}
  </div>;
}

function Assignment({ proposal, current, available, disabled, submit }: {
  proposal: string; current: string | null; available: PlanSummary[];
  disabled: boolean; submit: (planId: string | null) => void;
}) {
  const [requested, setRequested] = useState(proposal || current || '');
  const choice = available.some(plan => plan.id === requested) ? requested : '';
  const valid = !!choice && choice !== current;
  return <form className="max-w-md" onSubmit={event => {
    event.preventDefault();
    if (valid) submit(choice);
  }}>
    <Field label="Nuevo plano">
      <select required disabled={disabled} value={choice} onChange={event => setRequested(event.target.value)}>
        <option value="">Selecciona un plano</option>
        {available.map(plan => <option key={plan.id} value={plan.id}>
          {plan.name}{!plan.enabled ? ' (sin publicar)' : ''}
        </option>)}
      </select>
    </Field>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={disabled || !valid}>{current ? 'Cambiar plano' : 'Asignar plano'}</Button>
      {current && <Button variant="secondary" disabled={disabled} onClick={() => submit(null)}>Retirar plano</Button>}
    </div>
  </form>;
}
