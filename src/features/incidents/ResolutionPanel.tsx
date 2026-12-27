import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import type { IncidentPort } from './incidents.ts';
import { pendingRequest, type Resolution } from './resolution.ts';

type Props = {
  id: string;
  api: IncidentPort;
  central: boolean;
  inProgress: boolean;
  expire: () => void;
  refresh: (closed: boolean) => void;
};

const labels = {
  submit: 'Solicitar resolución', approval: 'Aprobar solicitud',
  rejection: 'Rechazar solicitud', exceptional: 'Cierre excepcional',
};

const confirmations = {
  submit: 'Confirmar envío', approval: 'Confirmar aprobación',
  rejection: 'Confirmar rechazo', exceptional: 'Confirmar cierre',
};

function Requests({ id, api, central, inProgress, expire, refresh }: Props) {
  const load = useCallback(() => api.history(id), [api, id]);
  const records = useRecords(load, expire);
  const [draft, setDraft] = useState<{ action: Resolution['action']; target?: string }>();
  const [description, describe] = useState('');
  const [reason, justify] = useState('');
  const pending = pendingRequest(records.data?.entries ?? []);
  const action = draft?.target === pending?.id ? draft?.action : undefined;
  function choose(action: Resolution['action']) {
    describe('');
    justify('');
    setDraft({ action, target: pending?.id });
  }
  const valid = action === 'approval' || (reason.trim() && (action !== 'submit' || description.trim()));

  function reset() {
    setDraft(undefined);
    describe('');
    justify('');
  }

  async function confirm() {
    if (!action || !valid || records.busy) return;
    const motivation = reason.trim();
    let command: Resolution;
    if (action === 'submit') {
      command = { action, description: description.trim(), reason: motivation };
    } else if (action === 'exceptional') {
      command = { action, reason: motivation };
    } else {
      if (!pending) return;
      command = action === 'approval' ? { action, requestId: pending.id }
        : { action, requestId: pending.id, reason: motivation };
    }
    const closed = action === 'approval' || action === 'exceptional';
    const saved = await records.save(() => api.resolve(id, command), data => data,
      closed ? '' : action === 'submit' ? 'Solicitud enviada.' : 'Solicitud rechazada.',
      'La incidencia ha cambiado. Revisa las solicitudes actualizadas.');
    if (saved) reset();
    if (!saved || !closed) records.reload();
    refresh(saved && closed);
  }

  return <>
    {records.error && <p role="alert" className="text-danger">{records.error}</p>}
    {records.notice && <p role="status" className="text-mint">{records.notice}</p>}
    {records.loading ? <p>Consultando solicitudes…</p> : records.loadError ?
      <Button variant="secondary" onClick={records.reload}>Reintentar consulta de solicitudes</Button> :
      <fieldset disabled={records.busy} className="grid min-w-0 gap-3">
        {pending ? <div className="space-y-1 border-l-2 border-mint pl-3">
          <h3 className="text-mint">Solicitud pendiente</h3>
          <p>Intervención: {pending.description}</p>
          <p>Motivo: {pending.reason}</p>
        </div> : <p>Sin solicitudes pendientes.</p>}
        {action ? <>
          <h3>{labels[action]}</h3>
          {action === 'submit' && <label>Descripción de la intervención
            <textarea className="block min-h-24 w-full rounded-md border border-line bg-surface p-2" required value={description} onChange={e => describe(e.target.value)} />
          </label>}
          {action === 'exceptional' && <p>Requiere autorización especial. Se cancelará cualquier solicitud pendiente.</p>}
          {(action === 'approval' || action === 'exceptional') &&
            <p>La incidencia se cerrará y el informe humano quedará pendiente.</p>}
          {action !== 'approval' && <label>Motivo
            <textarea className="block min-h-24 w-full rounded-md border border-line bg-surface p-2" required value={reason} onChange={e => justify(e.target.value)} />
          </label>}
          <Button disabled={!valid} onClick={confirm}>{confirmations[action]}</Button>
          <Button variant="secondary" onClick={reset}>Cancelar</Button>
        </> : <>
          {!central && !pending && inProgress && <Button onClick={() => choose('submit')}>{labels.submit}</Button>}
          {central && pending && inProgress && <>
            <Button onClick={() => choose('approval')}>{labels.approval}</Button>
            <Button variant="secondary" onClick={() => choose('rejection')}>{labels.rejection}</Button>
          </>}
          {central && <Button variant="danger" onClick={() => choose('exceptional')}>{labels.exceptional}</Button>}
          <Button variant="secondary" onClick={records.reload}>Actualizar solicitudes</Button>
        </>}
      </fieldset>}
  </>;
}

export function ResolutionPanel({ revision, open, toggle, ...props }: Props & {
  revision: string; open: boolean; toggle: (open: boolean) => void;
}) {
  return <section aria-label="Resolución" className="space-y-3 text-sm wrap-anywhere">
    <Button id="resolve" variant={props.central ? 'secondary' : 'primary'} aria-expanded={open}
      onClick={() => toggle(!open)}>Resolución de incidencia</Button>
    {open && <Requests key={revision} {...props} />}
  </section>;
}
