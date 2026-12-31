import { useCallback } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { AiReport } from '../../shared/ui/AiReport.tsx';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import type { IncidentReportPort } from './report.ts';

type Props = { id: string; api: IncidentReportPort; expire: () => void; canDelete?: boolean };

export function IncidentDocuments({ id, api, expire, canDelete = false }: Props) {
  const load = useCallback(() => api.report(id), [api, id]);
  const record = useRecords(load, expire);
  const report = record.data;

  return <section aria-label="Documentos de la incidencia" className="space-y-3 rounded-md border border-line bg-surface p-3">
    <h4>Documentos de la incidencia</h4>
    {record.loading ? <p role="status">Cargando documentos…</p> : record.loadError || !report ? <>
      <p role="alert">No se pudieron consultar los documentos de la incidencia.</p>
      <Button variant="secondary" onClick={record.reload}>Reintentar documentos</Button>
    </> : <>
      {record.notice && <p role="status" className="text-mint">{record.notice}</p>}
      {record.error && <p role="alert" className="text-danger">{record.error}</p>}
      <section aria-label="Informe automático">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5>Informe automático</h5>
          {canDelete && report.aiReport && <ArchiveButton action="delete" label="informe automático"
            disabled={record.busy} onConfirm={() => void removeAutomatic()} />}
        </div>
        <AiReport report={report.aiReport} />
      </section>
      <section aria-label="Informe humano" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5>Informe humano</h5>
          {canDelete && report.status === 'COMPLETED' && <ArchiveButton action="delete" label="informe humano"
            disabled={record.busy} onConfirm={() => void removeHuman()} />}
        </div>
        {report.status === 'COMPLETED' ? <>
          <p role="status" className="text-mint">Completado</p>
          <p className="text-sm text-muted">Autor · {report.authorId} · {new Date(report.completedAt).toLocaleString('es-ES')}</p>
          <p className="rounded-md bg-ink p-3 whitespace-pre-wrap">{report.content}</p>
        </> : <p className="text-muted">Pendiente de completar.</p>}
      </section>
    </>}
  </section>;

  async function removeHuman() {
    await record.save(() => api.deleteHuman(id), (_, result) => result,
      'Informe humano eliminado.', 'No se pudo eliminar el informe humano.');
  }

  async function removeAutomatic() {
    await record.save(() => api.deleteAutomatic(id), (_, result) => result,
      'Informe automático eliminado.', 'No se pudo eliminar el informe automático.');
  }
}
