import { aiReportEs } from '../locale/es.ts';

export function AiReport({ report, collapsible }: { report?: string | null; collapsible?: boolean }) {
  if (collapsible) return report ? <details className="min-w-0 text-sm">
    <summary>Informe automático de IA</summary>
    <p className="mt-2 whitespace-pre-wrap">{aiReportEs(report)}</p>
  </details> : null;
  return <section aria-label="Informe automático de IA" className="space-y-2 rounded-md border border-line bg-ink p-3">
    <h4>Informe automático de IA</h4>
    {report ? <p className="whitespace-pre-wrap">{aiReportEs(report)}</p>
      : <p className="text-muted">No hay informe automático disponible para esta situación.</p>}
  </section>;
}
