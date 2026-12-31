import type { PlansPort } from '../console/plans.ts';
import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { AiReport } from '../../shared/ui/AiReport.tsx';
import { states } from '../operations/activeAttention.ts';
import { allowed, type Change, type IncidentPort } from './incidents.ts';

const messages = {
  activate: 'Intervención activada.',
  assign: 'Responsable asignado.',
  reassign: 'Responsable sustituido.',
  remove: 'Asignación retirada.',
};

type Props = {
  id: string;
  api: IncidentPort;
  plans: PlansPort;
  initialReport: string | null;
  expire: () => void;
  refresh: () => void;
};

export function IncidentPanel({ id, api, plans, initialReport, expire, refresh }: Props) {
  const load = useCallback(() => api.detail(id), [api, id]);
  const detail = useRecords(load, expire);
  const loadRoster = useCallback(async () => {
    const [officers, available] = await Promise.all([api.officers(), plans.list()]);
    const names = new Map(available.map(plan => [plan.id, plan.name]));
    return officers.map(officer => ({
      ...officer, planName: officer.planId ? names.get(officer.planId) ?? 'Plano no disponible' : 'Sin plano',
    }));
  }, [api, plans]);
  const officers = useRecords(loadRoster, expire);
  const [selected, select] = useState('');
  const [pending, confirm] = useState<Change>();
  const item = detail.data;
  const current = item?.responsibleOfficerId;
  const roster = officers.data ?? [];
  const name = (key: string) => roster.find(o => o.id === key)?.name ?? key;
  const assignment: Change = { action: current ? 'reassign' : 'assign', officerId: selected };

  async function submit(change: Change) {
    if (!item || detail.busy || !allowed(item, change)) return;
    const saved = await detail.save(() => api.change(id, change), (_, result) => ({
      ...result,
      aiReport: result.aiReport ?? item.aiReport,
    }),
      messages[change.action], 'La incidencia o el efectivo han cambiado. Revisa los datos actualizados.');
    confirm(undefined);
    select('');
    if (!saved) {
      detail.reload();
      officers.reload();
    }
    refresh();
  }

  return <section id="management" tabIndex={-1} aria-label="Gestión de incidencia" className="space-y-3 rounded-md border border-line bg-ink p-3 text-sm">
    <h3>Gestión de incidencia</h3>
    {detail.error && <p role="alert" className="text-danger">{detail.error}</p>}
    {detail.notice && <p role="status" className="text-mint">{detail.notice}</p>}
    {detail.loading ? <p>Cargando incidencia…</p> : detail.loadError || !item ?
      <Button variant="secondary" onClick={detail.reload}>Reintentar consulta de incidencia</Button> : <>
        <details><summary>Alerta de origen</summary>{item.alertId}</details>
        <AiReport report={item.aiReport ?? initialReport} collapsible />
        <p>{item.status === 'RESOLVED' ? 'Resuelta' : states[item.status]} · {current ? name(current) : 'Sin asignar'}</p>
        {item.status !== 'RESOLVED' && <fieldset disabled={detail.busy} className="min-w-0 space-y-3">
          {pending ? <>
            <p>{pending.action === 'reassign' ? 'Reasignar a ' + name(pending.officerId) : 'Retirar la asignación'}.
              Se cancelará cualquier solicitud de resolución pendiente.</p>
            <Button onClick={() => submit(pending)}>Confirmar cambio</Button>
            <Button variant="secondary" onClick={() => confirm(undefined)}>Cancelar</Button>
          </> : <>
            {allowed(item, { action: 'activate' }) &&
              <Button onClick={() => submit({ action: 'activate' })}>Activar intervención</Button>}
            {officers.loading ? <p>Cargando efectivos…</p> : officers.loadError ?
              <Button variant="secondary" onClick={officers.reload}>Reintentar consulta de efectivos</Button> :
              !roster.some(o => o.id !== current) ? <p>No hay otros efectivos disponibles.</p> : <>
                <label>Efectivo responsable
                  <select value={selected} onChange={event => select(event.target.value)}>
                    <option value="">Selecciona un efectivo</option>
                    {roster.filter(o => o.id !== current).map(o => <option key={o.id} value={o.id}>
                      {o.name} · {o.planName}
                    </option>)}
                  </select>
                </label>
                <Button disabled={!allowed(item, assignment)} onClick={() => current ? confirm(assignment) : submit(assignment)}>
                  {current ? 'Reasignar' : 'Asignar'}
                </Button>
              </>}
            {current && <Button variant="secondary" onClick={() => confirm({ action: 'remove' })}>Retirar asignación</Button>}
          </>}
        </fieldset>}
      </>}
  </section>;
}
