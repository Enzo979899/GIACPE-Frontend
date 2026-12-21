export function AiReport({ report }: { report?: string | null }) {
  return <section aria-label="Informe automático de IA" className="space-y-2 rounded-md border border-line bg-ink p-3">
    <h4>Informe automático de IA</h4>
    {report ? <p className="whitespace-pre-wrap">{report}</p>
      : <p className="text-muted">No hay informe automático disponible para esta situación.</p>}
  </section>;
}
