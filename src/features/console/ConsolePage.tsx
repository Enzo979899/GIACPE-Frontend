import { useCallback, useState } from 'react';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { FloorViewer } from './FloorViewer.tsx';
import type { FloorPlansPort } from './floorPlans.ts';
import type { Camera, CamerasPort } from '../cameras/cameras.ts';
import type { Zone, ZonesPort } from '../zones/zones.ts';

type ConsoleProps = {
  plans: FloorPlansPort;
  zones: ZonesPort;
  cameras: CamerasPort;
  onExpired: () => void;
};

export function ConsolePage({ plans, zones, cameras, onExpired }: ConsoleProps) {
  const load = useCallback(() => zones.list(), [zones]);
  const { data = [], loading, loadError, reload } = useRecords(load, onExpired);
  const loadCameras = useCallback(() => cameras.list(), [cameras]);
  const cameraRecords = useRecords(loadCameras, onExpired);
  const [selection, select] = useState<{ zoneId: string | null; cameraId?: string }>();
  const selected = selection ? data.find(zone => zone.id === selection.zoneId) : data[0];
  const assigned = cameraRecords.data?.filter(camera => camera.zoneId === selected?.id);
  function selectCamera(camera: Camera) {
    select({ zoneId: camera.zoneId, cameraId: camera.id });
  }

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
                  aria-pressed={selected?.id === zone.id}
                  onClick={() => select({ zoneId: zone.id })}
                  className="min-h-11 w-full cursor-pointer rounded-md border border-transparent px-3 py-2 text-left hover:bg-ink aria-pressed:border-mint aria-pressed:bg-selected aria-pressed:font-semibold"
                >
                  {zone.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FloorViewer api={plans} onExpired={onExpired} zones={data} cameras={cameraRecords.data ?? []}
        zoneId={selected?.id} cameraId={selection?.cameraId}
        onZone={zoneId => select({ zoneId })} onCamera={selectCamera} />

      <section aria-label="Detalle de zona" aria-live="polite" className="space-y-4 rounded-lg border border-line bg-surface p-4 wrap-anywhere">
        {selected ? <ZoneHeading zone={selected} /> :
          <h2 className="text-lg">{selection?.cameraId ? 'Cámara sin zona disponible' : 'Detalle de zona'}</h2>}
        {cameraRecords.loading && <p role="status">Cargando cámaras…</p>}
        {cameraRecords.loadError && (
          <>
            <p role="alert">No se pudieron cargar las cámaras.</p>
            <Button variant="secondary" onClick={cameraRecords.reload}>Reintentar</Button>
          </>
        )}
        {selected && <h3 className="border-t border-line pt-4">Cámaras asignadas</h3>}
        {selected && assigned?.length === 0 && <p className="text-muted">Sin cámaras asignadas.</p>}
        <ul className="space-y-2">
          {(selected ? assigned : cameraRecords.data?.filter(c => c.id === selection?.cameraId))?.map(camera => (
            <li key={camera.id}>
              <button type="button" aria-pressed={selection?.cameraId === camera.id}
                onClick={() => selectCamera(camera)}
                className="min-h-11 w-full cursor-pointer rounded-md border border-line bg-ink/50 px-3 py-2 text-left font-mono text-sm hover:bg-ink aria-pressed:border-mint aria-pressed:bg-selected">
                {camera.technicalReference}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ZoneHeading({ zone }: { zone: Zone }) {
  return (
    <>
      <h2>{zone.name}</h2>
      {zone.status === 'ACTIVE'
        ? <p className="w-fit rounded-md bg-mint px-3 py-1 text-sm font-semibold text-ink">Activa</p>
        : <p className="w-fit rounded-md bg-line px-3 py-1 text-sm">Inactiva</p>}
    </>
  );
}
