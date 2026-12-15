import { PositionEditor, type Catalogs } from './PositionEditor.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import { imageError, type FloorPlansPort, type Plan } from './floorPlans.ts';

type Props = { api: FloorPlansPort; onExpired: () => void };

export function PlansPage({ api, onExpired, cameras, zones }: Props & Catalogs) {
  const [editing, setEditing] = useState(false);
  const load = useCallback(() => Promise.all([api.floors(), api.list()]), [api]);
  const records = useRecords(load, onExpired);
  const [floors = [], plans = []] = records.data ?? [];
  const [floorId, setFloorId] = useState('');
  const [planId, setPlanId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const floor = floors.find(f => f.id === floorId);
  const available = plans.filter(p => !p.floorId);
  const plan = available.find(p => p.id === planId);
  const current = plans.find(p => p.id === floor?.planId);

  async function run(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setNotice(await action());
      records.reload();
    } catch (failure) {
      const status = failure instanceof HttpError ? failure.status : undefined;
      if (status === 401) onExpired();
      else if (status === 403) setError('No tienes permiso para gestionar planos.');
      else if (status === 413 || status === 415) setError('Usa un PNG o JPEG de hasta 10 MB y 25 megapíxeles.');
      else if (status === 400) setError('Comprueba el nombre y la validez de la imagen.');
      else if (status === 409 || status === 404) {
        setError('Conflicto al guardar. Comprueba los nombres, la asignación del plano y las cámaras o zonas activas.');
        records.reload();
      } else setError('No se pudo completar la operación. Actualiza los datos antes de reintentar.');
    } finally {
      setBusy(false);
    }
  }

  if (editing) return <PositionEditor api={api} cameras={cameras} zones={zones} plans={plans}
    onExpired={onExpired} close={() => { setEditing(false); records.reload(); }} />;

  return <Panel>
    <h2>Planos del recinto</h2>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {records.loadError && <p role="alert">No se pudieron consultar las plantas y los planos.</p>}
    <div className="facility-actions">
      <Button variant="secondary" disabled={busy || records.loading} onClick={records.reload}>Actualizar datos</Button>
      <Button className="ms-2" disabled={busy || records.loading || records.loadError || !plans.length}
        onClick={() => { setNotice(''); setError(''); setEditing(true); }}>Editar posiciones</Button>
    </div>
    {records.loading && <p role="status">Consultando planos…</p>}
    <fieldset disabled={busy || records.loading || records.loadError} className="grid min-w-0 gap-6 lg:grid-cols-2">
      <div className="grid min-w-0 content-start gap-5">
        <details open={!floors.length}>
          <summary>Crear planta</summary>
          <form className="mt-3" onSubmit={event => {
            event.preventDefault();
            const form = event.currentTarget;
            const name = String(new FormData(form).get('name')).trim();
            if (!name) return setError('Indica el nombre de la planta.');
            void run(async () => {
              setFloorId((await api.createFloor(name)).id);
              form.reset();
              return 'Planta creada.';
            });
          }}>
            <Field label="Nombre de la planta"><input name="name" required maxLength={150} /></Field>
            <Button type="submit">Guardar planta</Button>
          </form>
        </details>
        <form onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const name = String(data.get('name')).trim();
          const file = data.get('image');
          if (!name || !(file instanceof File)) return setError('Indica el nombre y la imagen.');
          const invalid = imageError(file);
          if (invalid) return setError(invalid);
          void run(async () => {
            setPlanId((await api.upload(name, file)).id);
            form.reset();
            return 'Plano cargado sin publicar.';
          });
        }}>
          <h3>Cargar un plano</h3>
          <Field label="Nombre del plano"><input name="name" required maxLength={150} /></Field>
          <Field label="Imagen PNG o JPEG · hasta 10 MB y 25 megapíxeles">
            <input name="image" type="file" accept="image/png,image/jpeg" required />
          </Field>
          <Button type="submit">Cargar plano</Button>
        </form>
      </div>
      <div className="grid min-w-0 content-start gap-4">
        <h3>Revisar y publicar</h3>
        <Field label="Planta de destino">
          <select value={floorId} onChange={e => setFloorId(e.target.value)}>
            <option value="">Selecciona una planta</option>
            {floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </Field>
        {floor && <p>Plano actual · {current?.name ?? 'Sin plano'}</p>}
        <Field label="Plano sin asignar">
          <select value={planId} onChange={e => setPlanId(e.target.value)}>
            <option value="">Selecciona un plano</option>
            {available.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        {floor && plan && !records.loading && !records.loadError &&
          <Review key={[floor.id, floor.planId, plan.id].join(':')} api={api} onExpired={onExpired}
            id={plan.id} replacing={!!floor.planId} publish={reviewed => void run(async () => {
              await api.publish(floor.id, plan.id, reviewed);
              setPlanId('');
              return 'Plano publicado en ' + floor.name + '.';
            })} />}
      </div>
    </fieldset>
  </Panel>;
}

function Review({ api, onExpired, id, replacing, publish }: Props & {
  id: string; replacing: boolean; publish: (reviewed: boolean) => void;
}) {
  const load = useCallback(() => Promise.all([api.details(id), api.image(id)]), [api, id]);
  const { data, loadError } = useRecords(load, onExpired);
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  useEffect(() => {
    if (!data || !image.current) return;
    const source = URL.createObjectURL(data[1]);
    image.current.src = source;
    return () => URL.revokeObjectURL(source);
  }, [data]);

  if (loadError || failed || (data && (data[0].plan.id !== id || data[0].plan.floorId))) {
    return <p role="alert">Plano no disponible para revisión. Actualiza los datos.</p>;
  }
  if (!data) return <p role="status">Preparando revisión…</p>;
  const [details] = data;
  const markers = positions(details);
  return <>
    <div className="relative overflow-hidden rounded-md">
      <img ref={image} alt={details.plan.name} className="w-full" onLoad={() => setReady(true)} onError={() => setFailed(true)} />
      {markers.map(({ label, x, y }) =>
        <span key={label} title={label} className="absolute size-3 -translate-1/2 rounded-full border-2 border-ink bg-mint"
          style={{ left: x * 100 + '%', top: y * 100 + '%' }} />)}
    </div>
    <p>Cámaras · {details.cameras.length} | Zonas · {details.zones.length}</p>
    <ul className="break-all text-sm text-muted">
      {markers.map(({ label, x, y }) =>
        <li key={label}>{label} · X {(x * 100).toFixed(1)} % · Y {(y * 100).toFixed(1)} %</li>)}
    </ul>
    {replacing && <label className="flex items-start gap-2">
      <input type="checkbox" disabled={!ready} checked={reviewed} onChange={e => setReviewed(e.target.checked)} />
      He revisado las posiciones de cámaras y zonas del nuevo plano. Las anteriores no se copian.
    </label>}
    <Button disabled={!ready || (replacing && !reviewed)} onClick={() => publish(reviewed)}>
      {replacing ? 'Sustituir plano' : 'Publicar plano'}
    </Button>
  </>;
}

function positions(plan: Plan) {
  return [
    ...plan.cameras.map(p => ({ ...p, label: 'Cámara ' + p.targetId })),
    ...plan.zones.map(p => ({ ...p, label: 'Zona ' + p.targetId })),
  ];
}
