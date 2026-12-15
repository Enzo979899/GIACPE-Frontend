import { useCallback, useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import { HistoryEntries } from '../incidents/IncidentHistory.tsx';
import { incidentId as normalizeId } from '../incidents/report.ts';
import { eligible, type ArchivePort, type Kind } from './archive.ts';

type Props = { api: ArchivePort; admin: boolean; expire: () => void };
const names = { incidents: 'Incidencias', alerts: 'Alertas' };

export function ArchivePage({ central, ...props }: Props & { central: boolean }) {
  const [kind, setKind] = useState<Kind>('incidents');
  return <section className="space-y-4 rounded-lg border border-line bg-surface p-4">
    <h2 className="text-xl">Archivo de casos</h2>
    {central && <div className="flex gap-2">
      {(['incidents', 'alerts'] as const).map(value =>
        <Button key={value} aria-pressed={kind === value} onClick={() => setKind(value)}
          variant={kind === value ? 'primary' : 'secondary'}>{names[value]}</Button>)}
    </div>}
    <Collection key={kind} kind={kind} {...props} />
  </section>;
}

function Collection({ kind, ...props }: Props & { kind: Kind }) {
  const { api, admin, expire } = props;
  const [value, setValue] = useState('');
  const [selected, select] = useState('');
  const load = useCallback(() => api.list(kind), [api, kind]);
  const { data, loading, loadError, reload } = useRecords(load, expire);
  const id = normalizeId(value);
  return <>
    {admin && <form className="grid gap-3" onSubmit={event => {
      event.preventDefault();
      if (id) select(id);
    }}>
      <label className="grid gap-2">UUID de la {kind === 'alerts' ? 'alerta descartada' : 'incidencia resuelta'}
        <input value={value} onChange={event => { setValue(event.target.value); select(''); }} />
      </label>
      {value && !id && <p>Introduce un UUID válido.</p>}
      <Button type="submit" disabled={!id}>Revisar antes de archivar</Button>
    </form>}
    {selected && <CasePanel key={selected} {...props} kind={kind} id={selected} refresh={reload} close={() => select('')} />}
    <h3>{names[kind]} archivadas</h3>
    {loading ? <p role="status">Consultando archivo…</p> : loadError ? <>
      <p role="alert">No se pudo consultar el archivo.</p>
      <Button onClick={reload}>Reintentar</Button>
    </> : data?.length ? <ul className="grid gap-2">
      {data.map(item => <li key={item.id}>
        <Button variant="secondary" className="max-w-full" onClick={() => { setValue(''); select(item.id); }}>
          Ver historial · {item.id}
        </Button>
      </li>)}
    </ul> : <p>Sin registros archivados.</p>}
  </>;
}

function CasePanel({ api, kind, admin, id, expire, refresh, close }: Props & {
  kind: Kind; id: string; refresh: () => void; close: () => void;
}) {
  const load = useCallback(async () => {
    const history = await api.history(kind, id);
    const allowed = admin && !history.archivedAt && eligible(kind, await api.status(kind, id));
    return { history, allowed };
  }, [admin, api, id, kind]);
  const { data, loading, loadError, busy, error, notice, reload, save } = useRecords(load, expire);

  async function archive() {
    const saved = await save(() => api.archive(kind, id), current => ({ ...current, allowed: false }),
      'Caso archivado correctamente.', 'El caso debe estar descartado o resuelto para poder archivarlo.');
    if (saved) {
      refresh();
      reload();
    }
  }

  return <article className="grid gap-3 rounded-md border border-line bg-ink p-4 text-sm">
    <Button variant="secondary" disabled={busy} onClick={close}>Cerrar detalle</Button>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Cargando historial…</p> : loadError || !data ? <>
      <p role="alert">No se pudo consultar el caso. Comprueba el identificador y tus permisos.</p>
      <Button onClick={reload}>Reintentar consulta</Button>
    </> : <>
      <p>Alerta: {data.history.alertId}</p>
      {data.history.incidentId && <p>Incidencia: {data.history.incidentId}</p>}
      {data.history.archivedAt ? <p className="text-mint">Archivado el {new Date(data.history.archivedAt).toLocaleString('es-ES')}</p>
        : data.allowed ? <>
          <p>El caso dejará de aparecer en las listas ordinarias. Se conservarán el historial y sus referencias.</p>
          <Button disabled={busy} onClick={archive}>Confirmar archivo</Button>
        </> : <p>Este caso no se puede archivar.</p>}
      <HistoryEntries entries={data.history.entries} />
    </>}
  </article>;
}
