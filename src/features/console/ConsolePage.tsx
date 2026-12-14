import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import type { CamerasPort } from '../cameras/cameras.ts';
import type { Zone, ZonesPort } from '../zones/zones.ts';

type ConsoleProps = {
  zones: ZonesPort;
  cameras: CamerasPort;
  onExpired: () => void;
};

export function ConsolePage({ zones, cameras, onExpired }: ConsoleProps) {
  const load = useCallback(() => zones.list(), [zones]);
  const { data = [], loading, loadError, reload } = useRecords(load, onExpired);
  const [selectedId, select] = useState<string>();
  const selected = data.find(zone => zone.id === selectedId) ?? data[0];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,3fr)_minmax(16rem,1.25fr)]">
      <section aria-labelledby="zone-list" className="rounded-lg border border-line bg-surface">
        <h2 id="zone-list" className="border-b border-line p-4 text-lg">Zonas del recinto</h2>
        {loading ? <p role="status" className="p-4">Cargando zonas…</p> : loadError ? (
          <div className="space-y-3 p-4">
            <p role="alert">No se pudieron cargar las zonas.</p>
            <Button variant="secondary" onClick={reload}>Reintentar</Button>
          </div>
        ) : data.length === 0 ? <p className="p-4 text-muted">No hay zonas registradas.</p> : (
          <ul className="max-h-60 overflow-y-auto p-2 lg:max-h-[60vh]">
            {data.map(zone => (
              <li key={zone.id}>
                <button
                  type="button"
                  aria-pressed={selected.id === zone.id}
                  onClick={() => select(zone.id)}
                  className="min-h-11 w-full cursor-pointer rounded-md border border-transparent px-3 py-2 text-left hover:bg-ink aria-pressed:border-mint aria-pressed:bg-selected aria-pressed:font-semibold"
                >
                  {zone.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="plan" className="flex flex-col rounded-lg border border-line bg-surface">
        <h2 id="plan" className="border-b border-line p-4 text-lg">Plano del recinto</h2>
        <div className="plan-grid grid min-h-52 flex-1 place-content-center justify-items-center gap-3 rounded-b-lg p-5 text-muted lg:min-h-[60vh]">
          <svg aria-hidden="true" viewBox="0 0 48 48" className="size-12 fill-none stroke-current" strokeWidth="1.5">
            <path d="M4 5h40v38H4z M17 5v15H4m13 8v15m0-10h14m0 10V20h13M31 5v7" />
          </svg>
          <p>Plano aún no disponible</p>
        </div>
      </section>

      <section aria-label="Detalle de zona" aria-live="polite" className="space-y-4 rounded-lg border border-line bg-surface p-4">
        {selected ? <ZoneDetail zone={selected} cameras={cameras} onExpired={onExpired} /> :
          <h2 className="text-lg">Detalle de zona</h2>}
      </section>
    </div>
  );
}

function ZoneDetail({ zone, cameras, onExpired }: { zone: Zone } & Omit<ConsoleProps, 'zones'>) {
  const load = useCallback(() => cameras.list(), [cameras]);
  const { data, loading, loadError, reload } = useRecords(load, onExpired);
  const assigned = data?.filter(camera => camera.zoneId === zone.id);

  return (
    <>
      <h2>{zone.name}</h2>
      {zone.status === 'ACTIVE'
        ? <p className="w-fit rounded-md bg-mint px-3 py-1 text-sm font-semibold text-ink">Activa</p>
        : <p className="w-fit rounded-md bg-line px-3 py-1 text-sm">Inactiva</p>}
      <h3 className="border-t border-line pt-4">Cámaras asignadas</h3>
      {loading && <p role="status">Cargando cámaras…</p>}
      {loadError && (
        <>
          <p role="alert">No se pudieron cargar las cámaras.</p>
          <Button variant="secondary" onClick={reload}>Reintentar</Button>
        </>
      )}
      {assigned && (assigned.length ? (
        <ul className="space-y-2">
          {assigned.map(camera => (
            <li key={camera.id} className="rounded-md border border-line bg-ink/50 px-3 py-2 font-mono text-sm">
              {camera.technicalReference}
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">Sin cámaras asignadas.</p>)}
    </>
  );
}
