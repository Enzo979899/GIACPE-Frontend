import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { IncidentHistory } from './IncidentHistory.tsx';
import type { IncidentPort } from './incidents.ts';
import { incidentId, reportContent } from './report.ts';
import { AiReport } from '../../shared/ui/AiReport.tsx';

export function ReportLookup({ open }: { open: (id: string) => void }) {
  const [value, setValue] = useState('');
  const id = incidentId(value);
  return <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
    event.preventDefault();
    if (id) open(id);
  }}>
    <label className="min-w-0 grow">ID de incidencia resuelta
      <input placeholder="UUID de la incidencia" value={value} onChange={event => setValue(event.target.value)} />
    </label>
    <Button type="submit" variant="secondary" disabled={!id}>Consultar informe</Button>
  </form>;
}

type Props = { id: string; api: IncidentPort; expire: () => void; refresh: () => void; close: () => void; canDelete?: boolean };

export function ReportPanel({ id, api, expire, refresh, close, canDelete = false }: Props) {
  const load = useCallback(() => api.report(id), [api, id]);
  const record = useRecords(load, expire);
  const [draft, setDraft] = useState('');
  const [confirming, setConfirming] = useState(false);
  const report = record.data;
  const content = reportContent(draft);

  async function complete() {
    if (!content || record.busy || report?.status !== 'PENDING') return;
    const saved = await record.save(() => api.completeReport(id, content), (_, result) => result,
      'Informe guardado.', 'El estado ha cambiado. Actualiza el informe antes de continuar.');
    setConfirming(false);
    if (saved) refresh();
  }

  return <section id="human-report" tabIndex={-1} aria-label="Informe humano"
    className="space-y-3 rounded-lg border border-line bg-surface p-4 wrap-anywhere">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>Informe humano</h2>
      <button className="console-back" disabled={record.busy} onClick={close}>← Volver a informes</button>
    </div>
    <details className="text-sm"><summary>Incidencia · {id.slice(0, 8)}</summary>
      <p>Incidencia: {id}</p>
      {report && <p>Alerta: {report.alertId}</p>}
    </details>
    {record.loading ? <p role="status">Cargando informe…</p> : record.loadError || !report ? <>
      <p role="alert">No se pudo consultar el informe. Comprueba el ID, la resolución y los permisos.</p>
      <Button onClick={record.reload}>Reintentar consulta</Button>
    </> : <>
      <p>Incidencia resuelta</p>
      {record.notice && <p role="status" className="text-mint">{record.notice}</p>}
      {record.error && <p role="alert" className="text-danger">{record.error}</p>}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <AiReport report={report.aiReport} collapsible />
        {canDelete && report.aiReport && <ArchiveButton action="delete" label="informe automático"
          disabled={record.busy} onConfirm={() => void removeAutomatic()} />}
      </div>
      {report.status === 'COMPLETED' ? <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-mint">Estado documental · Completado</p>
          {canDelete && <ArchiveButton action="delete" label="informe humano"
            disabled={record.busy} onConfirm={() => void removeHuman()} />}
        </div>
        <p className="text-sm text-muted">Autor · {report.authorId} · {new Date(report.completedAt).toLocaleString('es-ES')}</p>
        <p className="rounded-md bg-ink p-3 whitespace-pre-wrap">{report.content}</p>
      </> : <fieldset disabled={record.busy} className="min-w-0 space-y-3">
        <legend>Estado documental · Pendiente</legend>
        <label>Contenido del informe
          <textarea rows={5} className="block w-full rounded-md border border-line bg-ink p-3"
            readOnly={confirming} value={draft} onChange={event => setDraft(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          {confirming ? <>
            <p className="w-full">El informe será definitivo. La incidencia seguirá resuelta.</p>
            <Button onClick={complete}>Confirmar informe</Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>Volver a editar</Button>
          </> : <>
            <Button disabled={!content} onClick={() => setConfirming(true)}>Completar informe</Button>
            <Button variant="secondary" onClick={record.reload}>Actualizar informe</Button>
          </>}
        </div>
      </fieldset>}
      <IncidentHistory id={id} api={api} expire={expire} revision={report.status === 'COMPLETED' ? 1 : 0} />
    </>}
  </section>;

  async function removeHuman() {
    const saved = await record.save(() => api.deleteHuman(id), (_, result) => result,
      'Informe humano eliminado.', 'No se pudo eliminar el informe humano.');
    if (saved) refresh();
  }

  async function removeAutomatic() {
    const saved = await record.save(() => api.deleteAutomatic(id), (_, result) => result,
      'Informe automático eliminado.', 'No se pudo eliminar el informe automático.');
    if (saved) refresh();
  }
}
