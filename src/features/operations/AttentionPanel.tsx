import { useState } from 'react';
import { Button } from '../../shared/ui/Button.tsx';
import { keyOf, elapsed, priorities, states, tones, types, validRange, matches } from './activeAttention.ts';
import type { Entry, Item, Filters, Location } from './activeAttention.ts';
import type { useAttention } from './useAttention.ts';

type Feed = ReturnType<typeof useAttention>;
export type PlaceNames = { cameras: Record<string, string> };

function place(item: Location, names: PlaceNames) {
  return names.cameras[item.cameraId] ?? item.cameraId ?? 'Sin cámara';
}

function title(item: Item) {
  return 'id' in item ? (types[item.type] ?? 'Caso') + ' · ' + item.id.slice(0, 8)
    : 'Informe · ' + item.incidentId.slice(0, 8);
}

export function Detail({ item, names, now, floor, locate }: {
  item: Entry; names: PlaceNames; now: number; floor?: string; locate?: () => void;
}) {
  return <section aria-label="Detalle operativo" className="space-y-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl">{title(item)}</h2>
      <strong className={tones[item.maxPriority]}>Prioridad {priorities[item.maxPriority] ?? 'desconocida'}</strong>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="font-semibold">{place(item, names)}{floor && ' · ' + floor}</p>
        <p className="text-muted">{states[item.status] ?? 'Sin estado'} · {elapsed(item.detectedAt, now)} · {new Date(item.detectedAt).toLocaleString('es-ES')}</p>
      </div>
      {locate && <button id="locate-case" className="min-h-10 cursor-pointer text-mint hover:underline" onClick={locate}>Ver en plano</button>}
    </div>
    {item.type === 'INCIDENT' && <p>Responsable: {item.responsibleOfficerId ?? 'Sin asignar'}</p>}
    <details>
      <summary>Identificadores</summary>
      <p>{types[item.type]}: {item.id}</p>
      <p>Cámara: {item.cameraId}</p>
    </details>
  </section>;
}

type Section = 'activity' | 'plan' | 'reports';

export function Overview({ feed, entries, central, filters, section, showShortcuts, navigate, shortcut, review }: {
  feed: Feed; entries: Entry[]; central: boolean; filters: Filters; section: Section;
  showShortcuts: boolean;
  navigate: (section: Section) => void; shortcut: (filters: Filters) => void; review: () => void;
}) {
  const { summary, list, markers, busy, reload } = feed;
  const cards = [
    { label: 'Todo', count: list.data && entries.length, filters: {} },
    { label: 'Alertas', name: 'Alertas pendientes', count: summary.data?.pendingAlerts, filters: { type: 'ALERT' } },
    { label: 'Incidencias', name: 'Incidencias activas', count: summary.data?.activeIncidents, filters: { type: 'INCIDENT' } },
    { label: 'Prioridad alta', count: list.data && entries.filter(e => e.maxPriority === 'HIGH').length, filters: { priority: 'HIGH' } },
  ];
  const reports = <button className="console-mode" aria-pressed={section === 'reports'}
    aria-label={'Informes pendientes · ' + (summary.data?.pendingHumanReports ?? '—')} onClick={() => navigate('reports')}>
    Informes <b>{summary.data?.pendingHumanReports ?? '—'}</b>
  </button>;

  return <header className="grid items-center gap-3 xl:grid-cols-[auto_1fr_auto] xl:gap-5">
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${central ? 'xl:contents' : 'xl:col-span-full'}`}>
      <h2 className="mr-auto text-lg">{central ? 'Resumen operativo' : 'Mis incidencias'}</h2>
      <div className="flex items-center gap-3 xl:order-2">
        {list.updated && <span className="hidden text-sm text-muted sm:inline">Actualizado a las {new Date(list.updated).toLocaleTimeString('es-ES')}</span>}
        <Button variant="secondary" className="max-sm:px-2" disabled={busy} onClick={reload}>{busy ? 'Actualizando…' : 'Actualizar'}</Button>
      </div>
    </div>
    {central && <>
      <div role="group" aria-label="Vistas de la consola" className="flex gap-1 md:hidden">
        <button className="console-mode" aria-pressed={section === 'activity'} onClick={() => navigate('activity')}>Actividad</button>
        <button className="console-mode" aria-pressed={section === 'plan'} onClick={() => navigate('plan')}>Plano</button>
        {reports}
      </div>
      {section === 'plan' && Object.values(filters).some(Boolean) && <button className="text-left text-sm text-mint md:hidden"
        onClick={() => navigate('activity')}>{validRange(filters) ? 'Ver filtros activos' : 'Corregir fechas del filtro'}</button>}
      <div className={`flex-wrap items-center gap-2 md:flex ${showShortcuts ? 'flex' : 'hidden'}`}>
        <div role="group" aria-label="Resumen global" className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
          {cards.map(card => <button key={card.label} className="console-mode"
            aria-label={(card.name ?? card.label) + ' · ' + (card.count ?? '—')}
            aria-pressed={section !== 'reports' && (card.filters.type ? filters.type === card.filters.type :
              card.filters.priority ? filters.priority === 'HIGH' : !Object.values(filters).some(Boolean))}
            onClick={() => shortcut(card.filters)}>
            {card.label} <b className={card.filters.priority && tones.HIGH}>{card.count ?? '—'}</b>
          </button>)}
          <div className="hidden md:block">{reports}</div>
        </div>
        <button id="review-link" onClick={review} className="ml-auto min-h-9 cursor-pointer text-sm font-medium text-mint hover:underline">
          Revisión de alertas
        </button>
      </div>
    </>}
    <div aria-live="polite" className="order-last col-span-full text-sm text-danger empty:hidden">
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
      <select value={selected ?? ''} onChange={event => {
        const next = { ...value, [key]: event.target.value };
        if (key === 'type') next.status = '';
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
  return <div id="filters" className="grid gap-3 border-b border-line p-3 text-sm text-muted @min-[26rem]:grid-cols-2">
    {central && field('type', 'Tipo', types)}
    {field('priority', 'Prioridad', priorities)}
    {field('status', 'Estado', statuses)}
    {field('cameraId', 'Cámara', names.cameras)}
    {(['from', 'to'] as const).map(key => <label key={key} className="min-w-0">
      {key === 'from' ? 'Desde' : 'Hasta (sin incluir)'}
      <input type="datetime-local" value={value[key] ?? ''} onChange={e => change({ ...value, [key]: e.target.value })} />
    </label>)}
    <Button className="self-end" variant="secondary" onClick={() => change({})}>Limpiar filtros</Button>
  </div>;
}

export function CaseList({ items, names, now, selected, pick, filters, central }: {
  items: Item[]; names: PlaceNames; now: number; selected?: string; pick: (item: Item) => void;
  filters?: Filters; central: boolean;
}) {
  return <ul className="divide-y divide-line">
    {items.map(item => <li key={keyOf(item)}>
      <button aria-pressed={selected === keyOf(item)} onClick={() => pick(item)} data-case={keyOf(item)}
        className="grid min-h-12 w-full cursor-pointer gap-1 border-l-3 border-transparent px-4 py-3 text-left text-sm wrap-anywhere hover:bg-ink focus-visible:-outline-offset-2 aria-pressed:border-mint aria-pressed:bg-selected">
        <span className="flex flex-wrap items-center justify-between gap-x-2">
          <strong>{title(item)}</strong>
          {'id' in item && <strong className={tones[item.maxPriority]}>{priorities[item.maxPriority] ?? 'Sin prioridad'}</strong>}
        </span>
        <span className="flex flex-wrap items-center justify-between gap-x-2 text-muted">
          <span>{place(item, names)} · {'id' in item ? states[item.status] ?? 'Sin estado' : 'Pendiente'}
            {central && 'type' in item && item.type === 'INCIDENT' && !item.responsibleOfficerId && ' · Sin asignar'}
          </span>
          <time dateTime={item.detectedAt} title={new Date(item.detectedAt).toLocaleString('es-ES')}>{elapsed(item.detectedAt, now)}</time>
        </span>
        {filters && 'type' in item && !matches(item, filters) && <span className="text-xs text-[#f4bf68]">Fuera del filtro</span>}
      </button>
    </li>)}
  </ul>;
}

export function AttentionPanel({ feed, central, filters, change, names, items, selected, pick, reports }: {
  feed: Feed; central: boolean; filters: Filters; change: (f: Filters) => void;
  names: PlaceNames; items: Item[]; selected?: string; pick: (item: Item) => void; reports: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const source = reports ? feed.summary : feed.list;
  const options: Record<keyof Filters, Record<string, string>> = {
    type: types, status: states, priority: priorities, cameraId: names.cameras, from: {}, to: {},
  };
  const active = Object.entries(filters).filter(([, value]) => value) as [keyof Filters, string][];
  return <section id="attention" tabIndex={-1} aria-labelledby="attention-title"
    className="@container min-w-0 rounded-lg border border-line bg-surface">
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
      <h2 id="attention-title" className="text-lg">{reports ? 'Informes pendientes' : 'Atención activa'}
        {source.data && validRange(filters) && <span className="text-muted"> · {items.length}</span>}
      </h2>
      {!reports && <Button id="filter-toggle" variant="secondary" aria-expanded={expanded} aria-controls="filters"
        onClick={() => setExpanded(!expanded)}>Filtros</Button>}
    </div>
    {!reports && expanded && <FilterBar value={filters} change={change} names={names} central={central} />}
    {!reports && active.length > 0 && <div className="flex flex-wrap gap-2 border-b border-line px-3 py-2">
      {active.map(([key, value]) => {
        const label = key === 'from' || key === 'to' ? (key === 'from' ? 'Desde ' : 'Hasta ') + value.replace('T', ' ')
          : options[key][value] ?? value;
        return <button key={key} aria-label={'Quitar filtro: ' + label} className="min-h-8 cursor-pointer rounded-md bg-selected px-2 text-sm hover:text-mint"
          onClick={() => {
            change({ ...filters, [key]: '' });
            document.getElementById('filter-toggle')?.focus();
          }}>{label} ×</button>;
      })}
    </div>}
    {!validRange(filters) ? <p className="p-4" role="alert">La fecha final debe ser posterior a la inicial.</p>
      : !source.data ? <p className="p-4">{source.error ?? 'Cargando datos…'}</p> : !items.length ?
        <p className="p-4 text-muted">{reports ? 'Sin informes pendientes.' : feed.list.data?.length
          ? 'Sin resultados para estos filtros.' : 'Sin actividad pendiente.'}</p> :
        <div className="md:max-h-[60dvh] md:overflow-auto">
          <CaseList items={items} names={names} now={source.updated ?? 0} selected={selected} pick={pick} central={central} />
        </div>}
  </section>;
}
