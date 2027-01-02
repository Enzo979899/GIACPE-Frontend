import type { EvidencePort } from '../evidence/evidence.ts';
import { EvidencePanel } from '../evidence/EvidencePanel.tsx';
import { useCallback, useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import { HttpError } from '../../shared/errors.ts';
import { priorities, tones, states } from '../operations/activeAttention.ts';
import { canDecide, statuses, type Decision, type Incident, type ReviewPort } from './review.ts';
import { AiReport } from '../../shared/ui/AiReport.tsx';
import { detectionLabel, operationalTextEs } from '../../shared/locale/es.ts';

type Props = {
  evidence: EvidencePort;
  canDelete: boolean;
  api: ReviewPort;
  initial?: string;
  names: { cameras: Record<string, string> };
  expire: () => void;
  refresh: () => void;
  close: () => void;
};

const date = (value: string) => new Date(value).toLocaleString('es-ES');

export function ReviewPanel(props: Props) {
  const [archived, setArchived] = useState(false);
  return (
    <section id="review" tabIndex={-1} aria-label="Revisión de alertas"
      className="space-y-4 rounded-lg border border-line bg-surface p-4 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg">Revisión de alertas</h2>
        <button className="console-back" onClick={props.close}>← {props.initial ? 'Volver al detalle' : 'Volver al listado'}</button>
      </div>
      {props.initial ? <Review key={props.initial} {...props} id={props.initial} archived={false} /> : <>
        <div className="flex flex-wrap gap-2">
          {[false, true].map(value => <Button key={String(value)} aria-pressed={archived === value}
            variant={archived === value ? 'primary' : 'secondary'} onClick={() => setArchived(value)}>
            {value ? 'Archivadas' : 'Pendientes'}
          </Button>)}
        </div>
        <Queue key={String(archived)} {...props} archived={archived} />
      </>}
    </section>
  );
}

function Queue(props: Props & { archived: boolean }) {
  const { api, archived, expire, names } = props;
  const [id, select] = useState<string>();
  const load = useCallback(() => api.list(archived), [api, archived]);
  const list = useRecords(load, expire);
  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[2fr_3fr]">
      <div className="max-h-96 space-y-2 overflow-auto">
        {list.loading ? <p role="status">Cargando alertas…</p> : list.loadError ?
          <Retry reload={list.reload} /> : list.data?.length === 0 ?
          <p>No hay alertas {archived ? 'archivadas' : 'pendientes'}.</p> :
          list.data?.map(a => <button key={a.id} aria-pressed={id === a.id} onClick={() => {
            select(a.id);
            requestAnimationFrame(() => document.getElementById('review-detail')?.focus());
          }}
            className="block w-full cursor-pointer rounded-md border border-line p-3 text-left hover:bg-ink aria-pressed:border-mint aria-pressed:bg-selected">
            <strong>{detectionLabel(a.detectionType)}</strong> · <span className={tones[a.maxPriority]}>{priorities[a.maxPriority]}</span>
            <span className="block text-sm">{names.cameras[a.cameraId] ?? a.cameraId} · {statuses[a.status]}</span>
            <span className="text-sm text-muted">{date(a.detectedAt)} · {a.id.slice(0, 8)}</span>
          </button>)}
      </div>
      {id ? <Review key={id} {...props} id={id} refresh={() => { list.reload(); props.refresh(); }} />
        : <p className="text-muted">Selecciona una alerta para consultar su evolución.</p>}
    </div>
  );
}

function Retry({ reload }: { reload: () => void }) {
  return <div><p role="alert">No se pudo consultar la información de alertas.</p>
    <Button variant="secondary" onClick={reload}>Reintentar</Button></div>;
}

function Review({ evidence, api, id, names, expire, refresh, archived, canDelete }: Props & { id: string; archived: boolean }) {
  const load = useCallback(() => api.detail(id), [api, id]);
  const detail = useRecords(load, expire);
  const [reason, setReason] = useState('');
  const [decision, choose] = useState<Decision>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [incident, setIncident] = useState<Incident>();
  const a = detail.data?.alert;

  async function submit() {
    if (!decision || busy || !a || !canDecide(a, reason)) return;
    setBusy(true);
    setError('');
    try {
      setIncident(await api.decide(id, decision, reason));
      setNotice(decision === 'confirmation' ? 'Alerta confirmada. Incidencia creada.' : 'Alerta descartada.');
    } catch (failure) {
      const status = failure instanceof HttpError ? failure.status : undefined;
      if (status === 401) return expire();
      if (status === 409) setNotice('Otro operador ya revisó esta alerta.');
      else if (status === 404) setNotice('La alerta ya no está disponible.');
      else if (status === 403) setNotice('No tienes permiso para revisar esta alerta.');
      else setError(status === 400 ? 'Revisa la justificación.' : 'No se pudo verificar el resultado. Comprueba el estado antes de repetir la operación.');
    }
    setBusy(false);
    choose(undefined);
    detail.reload();
    refresh();
  }

  return (
    <article id="review-detail" tabIndex={-1} className="min-w-0 space-y-3 rounded-md bg-ink p-4">
      {notice && <p role="status" className="text-mint">{notice}</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {incident && <details>
        <summary className="cursor-pointer text-mint">Ver incidencia creada</summary>
        <p>{incident.id} · {states[incident.status]} · Prioridad {priorities[incident.maxPriority]}</p>
        <p>Cámara {names.cameras[incident.cameraId] ?? incident.cameraId} · Alerta {incident.alertId}</p>
      </details>}
      {detail.loading ? <p role="status">Consultando alerta…</p> : detail.loadError || !a ?
        <Retry reload={detail.reload} /> : <>
        <h3>{detectionLabel(a.detectionType)} · {statuses[a.status]}</h3>
        <details className="text-sm text-muted"><summary>Alerta · {a.id.slice(0, 8)} · {date(a.detectedAt)}</summary>{a.id}</details>
        <p>{names.cameras[a.cameraId] ?? a.cameraId}</p>
        <p>Prioridad {priorities[a.maxPriority]} · {a.evidenceAvailable ? 'Evidencias disponibles' : 'Sin evidencias'}</p>
        <AiReport report={a.aiReport} collapsible />
        <EvidencePanel api={evidence} source="alerts" id={id} expire={expire} canDelete={canDelete}
          onChanged={detail.reload} />
        <details className="border-t border-line pt-3">
          <summary>Evolución ({detail.data?.history.length})</summary>
          {!detail.data?.history.length && <p>Sin cambios registrados.</p>}
          <ol className="max-h-48 space-y-2 overflow-auto text-sm">
            {detail.data?.history.map((event, index) => <li key={index}>
              <span className="text-muted">{date(event.occurredAt)}</span> · {operationalTextEs(event.description)}
            </li>)}
          </ol>
        </details>
        {!archived && !notice && a.status === 'PENDING' && <fieldset disabled={busy} className="min-w-0 space-y-3">
          <label className="block">Justificación {a.evidenceAvailable ? '(opcional)' : '(obligatoria sin evidencias)'}
            <textarea required={!a.evidenceAvailable} value={reason} onChange={event => setReason(event.target.value)}
              className="mt-1 block w-full rounded-md border border-line bg-surface p-2" />
          </label>
          {decision ? <>
            <p>{decision === 'confirmation' ? 'Se creará una incidencia abierta.' : 'El descarte es definitivo y no creará una incidencia.'}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant={decision === 'discard' ? 'danger' : 'primary'} disabled={!canDecide(a, reason)}
                onClick={submit}>{busy ? 'Guardando…' : 'Aplicar decisión'}</Button>
              <Button variant="secondary" onClick={() => choose(undefined)}>Cancelar</Button>
            </div>
          </> : <div className="flex flex-wrap gap-2">
            <Button onClick={() => choose('confirmation')}>Confirmar alerta</Button>
            <Button variant="danger" onClick={() => choose('discard')}>Descartar alerta</Button>
          </div>}
        </fieldset>}
      </>}
    </article>
  );
}
