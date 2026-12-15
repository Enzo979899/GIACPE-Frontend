import { Button } from '../../shared/ui/Button.tsx';
import { keyOf, elapsed, priorities, states, tones, types, validRange } from './activeAttention.ts';
import type { Item, Filters, Location } from './activeAttention.ts';
import type { useAttention } from './useAttention.ts';

type Feed = ReturnType<typeof useAttention>;
export type PlaceNames = { zones: Record<string, string>; cameras: Record<string, string> };
function place(item: Location, names: PlaceNames) {
  const zone = item.zoneId ? names.zones[item.zoneId] ?? item.zoneId : 'Sin zona';
  return zone + ' · ' + (names.cameras[item.cameraId] ?? item.cameraId ?? 'Sin cámara');
}

function title(item: Item) {
  return 'id' in item ? (types[item.type] ?? 'Caso') + ' · ' + item.id.slice(0, 8)
    : 'Informe · ' + item.incidentId.slice(0, 8);
}

export function Detail({ item, names, now, clear }: {
  item: Item; names: PlaceNames; now: number; clear: () => void;
}) {
  return <section aria-label="Detalle operativo" className="space-y-2 rounded-md border border-mint bg-ink p-3 text-sm wrap-anywhere">
    <h3>{title(item)}</h3>
    {'id' in item ? <>
      <p className={tones[item.maxPriority]}>Prioridad {priorities[item.maxPriority] ?? 'desconocida'} · {states[item.status] ?? 'Sin estado'}</p>
      <p>{item.id}</p>
      {item.type === 'INCIDENT' && <p>Responsable: {item.responsibleOfficerId ?? 'Sin asignar'}</p>}
    </> : <><p>Incidencia: {item.incidentId}</p><p>Alerta: {item.alertId}</p></>}
    <p>{place(item, names)}</p>
    <p>{new Date(item.detectedAt).toLocaleString('es-ES')} · {elapsed(item.detectedAt, now)}</p>
    <Button variant="secondary" onClick={clear}>Cerrar detalle</Button>
  </section>;
}

export function Overview({ feed, central, show }: {
  feed: Feed; central: boolean; show: (filters: Filters, reports?: boolean) => void;
}) {
  const { summary, list, markers, busy, reload } = feed;
  const cards = [
    { label: 'Alertas pendientes', count: summary.data?.pendingAlerts, filters: { type: 'ALERT' } },
    { label: 'Incidencias activas', count: summary.data?.activeIncidents, filters: { type: 'INCIDENT' } },
    { label: 'Informes pendientes', count: summary.data?.pendingHumanReports, filters: {}, reports: true },
    { label: 'Prioridad alta', count: list.data?.filter(e => e.maxPriority === 'HIGH').length, filters: { priority: 'HIGH' } },
  ];
  return <header className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>{central ? 'Resumen operativo' : 'Mis incidencias'}</h2>
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        {list.updated && <span>Listado actualizado a las {new Date(list.updated).toLocaleTimeString('es-ES')}</span>}
        <Button variant="secondary" disabled={busy} onClick={reload}>{busy ? 'Actualizando…' : 'Actualizar'}</Button>
      </div>
    </div>
    {central && <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {cards.map(card => <button key={card.label} disabled={card.count == null}
        className="rounded-lg border border-line bg-surface p-3 text-left text-sm text-muted enabled:cursor-pointer enabled:hover:border-mint"
        onClick={() => show(card.filters, card.reports)}>
        {card.label}
        <strong className={'block text-2xl tabular-nums ' + (card.filters.priority ? tones.HIGH : 'text-content')}>{card.count ?? '—'}</strong>
      </button>)}
    </div>}
    <div aria-live="polite" className="text-sm text-danger">
      {summary.error && <p>Resumen: {summary.error}</p>}
      {markers.error && <p>Marcadores: {markers.error}</p>}
      {list.error && <p>Atención activa: {list.error}</p>}
    </div>
  </header>;
}

function FilterBar({ value, change, names, central }: {
  value: Filters; change: (filters: Filters) => void; names: PlaceNames; central: boolean;
}) {
  function field(key: keyof Filters, label: string, options: Record<string, string>) {
    const selected = value[key];
    return <label className="min-w-0">{label}
      <select value={value[key] ?? ''} onChange={event => {
        const next = { ...value, [key]: event.target.value };
        if (key === 'type') next.status = '';
        if (key === 'zoneId') next.cameraId = '';
        change(next);
      }}>
        <option value="">Todos</option>
        {selected && !Object.hasOwn(options, selected) && (
          <option value={selected} disabled>{label} fuera del listado</option>
        )}
        {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>;
  }
  const statuses: Record<string, string> = !central || value.type === 'INCIDENT' ? { OPEN: states.OPEN, IN_PROGRESS: states.IN_PROGRESS }
    : value.type === 'ALERT' ? { PENDING: states.PENDING } : states;
  return <div className="grid gap-3 text-sm text-muted sm:grid-cols-2 xl:grid-cols-4">
    {central && field('type', 'Tipo', types)}
    {field('priority', 'Prioridad', priorities)}
    {field('status', 'Estado', statuses)}
    {field('zoneId', 'Zona', names.zones)}
    {field('cameraId', 'Cámara', names.cameras)}
    {(['from', 'to'] as const).map(key => <label key={key} className="min-w-0">
      {key === 'from' ? 'Desde' : 'Hasta (sin incluir)'}
      <input type="datetime-local" value={value[key] ?? ''} onChange={e => change({ ...value, [key]: e.target.value })} />
    </label>)}
    <Button className="self-end" variant="secondary" onClick={() => change({})}>Limpiar filtros</Button>
  </div>;
}

export function AttentionPanel({ feed, central, filters, change, names, items, selected, pick, reports }: {
  feed: Feed; central: boolean; filters: Filters; change: (f: Filters) => void;
  names: PlaceNames; items: Item[]; selected?: string; pick: (item: Item) => void; reports: boolean;
}) {
  const source = reports ? feed.summary : feed.list;
  return <section id="attention" tabIndex={-1} aria-labelledby="attention-title"
    className="min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="attention-title">{reports ? 'Informes pendientes' : 'Atención activa'}</h2>
      {reports && <Button variant="secondary" onClick={() => change({})}>Volver al listado</Button>}
    </div>
    {!reports && <FilterBar value={filters} change={change} names={names} central={central} />}
    {!validRange(filters) ? <p role="alert">La fecha final debe ser posterior a la inicial.</p>
      : !source.data ? <p>{source.error ?? 'Cargando datos…'}</p> : <>
        <p className="text-sm text-muted">{items.length} resultados {source.error}</p>
        {!items.length && <p>{reports ? 'Sin informes pendientes.' : feed.list.data?.length
          ? 'Sin resultados para estos filtros.' : 'Sin actividad pendiente.'}</p>}
        <ul className="max-h-[55vh] divide-y divide-line overflow-auto">
          {items.map(item => <li key={keyOf(item)}>
            <button aria-pressed={selected === keyOf(item)} onClick={() => pick(item)}
              className="grid min-h-12 w-full cursor-pointer gap-2 rounded-md p-3 text-left text-sm wrap-anywhere hover:bg-ink focus-visible:-outline-offset-2 aria-pressed:bg-selected xl:grid-cols-[1fr_2fr_1fr_3fr_2fr_1fr] xl:items-center">
              {'id' in item && <strong className={tones[item.maxPriority]}>{priorities[item.maxPriority] ?? 'Sin prioridad'}</strong>}
              <strong>{title(item)}</strong>
              <span>{'id' in item ? states[item.status] ?? 'Sin estado' : 'Pendiente'}</span>
              <span>{place(item, names)}
                {central && 'type' in item && item.type === 'INCIDENT' && !item.responsibleOfficerId &&
                  <span className="block text-muted">Sin asignar</span>}
              </span>
              <span className="text-muted">{new Date(item.detectedAt).toLocaleString('es-ES')}</span>
              <span>{elapsed(item.detectedAt, source.updated ?? 0)}</span>
            </button>
          </li>)}
        </ul>
      </>}
  </section>;
}
