import { useCallback, useEffect, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Modal } from '../../shared/ui/Modal.tsx';
import { labels, unavailable, type Evidence, type EvidencePort, type Source } from './evidence.ts';

type Props = {
  api: EvidencePort;
  source: Source;
  id: string;
  expire: () => void;
  canDelete?: boolean;
  initialOpen?: boolean;
  onChanged?: () => void;
};

function useEvidence<T>(load: (signal: AbortSignal) => Promise<T>, expire: () => void) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    load(signal).then(value => {
      if (!signal.aborted) setData(value);
    }).catch(failure => {
      if (signal.aborted) return;
      const status = failure instanceof HttpError ? failure.status : undefined;
      if (status === 401) expire();
      else if (status === 403) setError('Acceso denegado a las evidencias.');
      else if (status === 404) setError('El contenido ya no está disponible.');
      else setError('No se pudo cargar la evidencia.');
    });
    return () => controller.abort();
  }, [load, expire, attempt]);

  function reload() {
    setData(undefined);
    setError('');
    retry(value => value + 1);
  }

  return { data, reload, failed: () => setError('No se pudo reproducir el archivo.'),
    feedback: error ? <div role="alert" className="space-y-2">
      <p className="text-danger">{error}</p>
      <Button variant="secondary" onClick={reload}>Reintentar</Button>
    </div> : !data && <p role="status">Cargando evidencias…</p> };
}

export function EvidencePanel(props: Props) {
  const [open, toggle] = useState(props.initialOpen ?? false);
  return <section aria-label="Evidencias multimedia" className="space-y-3 text-sm">
    <Button variant="secondary" aria-expanded={open} onClick={() => toggle(!open)}>
      {open ? 'Ocultar evidencias' : 'Ver evidencias'}
    </Button>
    {open && <Gallery {...props} />}
  </section>;
}

function Gallery(props: Props) {
  const { api, source, id, expire, canDelete = false } = props;
  const load = useCallback((signal: AbortSignal) => api.list(source, id, signal), [api, source, id]);
  const list = useEvidence(load, expire);
  const [selected, select] = useState<string>();
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [removing, setRemoving] = useState<Evidence>();
  const [removalReason, setRemovalReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  async function remove(entry: Evidence, reason?: string) {
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(source, id, entry.id, reason);
      select(undefined);
      setRemoving(undefined);
      setRemovalReason('');
      setReasonError('');
      list.reload();
      props.onChanged?.();
    } catch (failure) {
      const status = failure instanceof HttpError ? failure.status : undefined;
      if (status === 401) expire();
      else if (status === 400 || status === 422) setDeleteError('El motivo no es válido. Debe tener contenido y no superar 500 caracteres.');
      else if (status === 403) setDeleteError('No tienes permiso para retirar esta evidencia.');
      else if (status === 404) setDeleteError('La evidencia ya no está disponible.');
      else setDeleteError('No se pudo retirar la evidencia.');
    } finally {
      setDeleting(false);
    }
  }

  if (!list.data) return list.feedback;
  return <>
    {deleteError && !removing && <p role="alert" className="text-danger">{deleteError}</p>}
    {!list.data.length && <p>No hay evidencias registradas.</p>}
    <ul className="space-y-2">
      {list.data.map(entry => {
        const reason = unavailable(entry);
        const active = selected === entry.id;
        return <li key={entry.id} className="space-y-2 rounded-md border border-line bg-ink p-3">
          <p>{labels[entry.type]} · <time className="text-muted" dateTime={entry.capturedAt}>
            {new Date(entry.capturedAt).toLocaleString('es-ES')}
          </time></p>
          {reason ? <p className="text-muted">{reason}</p> : <>
            <Button variant="secondary" aria-expanded={active} onClick={() => select(active ? undefined : entry.id)}>
              {active ? 'Cerrar archivo' : entry.type === 'SELECTED_CLIP' ? 'Ver clip' : 'Ver imagen'}
            </Button>
            {active && <Preview {...props} entry={entry} />}
          </>}
          {canDelete && !reason && (source === 'alerts'
            ? <Button variant="danger" disabled={deleting} aria-label={'Retirar ' + labels[entry.type].toLowerCase()}
                aria-haspopup="dialog" onClick={() => { setRemoving(entry); setRemovalReason(''); setReasonError(''); setDeleteError(''); }}>
                Retirar
              </Button>
            : <ArchiveButton action="delete" label={labels[entry.type].toLowerCase()}
                disabled={deleting} onConfirm={() => void remove(entry)} />)}
        </li>;
      })}
    </ul>
    <Button variant="secondary" onClick={() => { select(undefined); list.reload(); }}>Actualizar evidencias</Button>
    {removing && <Modal title={'Retirar ' + labels[removing.type].toLowerCase()} close={() => { setRemoving(undefined); setDeleteError(''); }}>
      <p>Indica el motivo de la retirada de esta evidencia.</p>
      <Field label="Motivo de la retirada">
        <textarea aria-describedby={reasonError ? 'evidence-removal-error' : undefined} maxLength={500} required
          value={removalReason} onChange={event => { setRemovalReason(event.target.value); setReasonError(''); }}
          className="min-h-28 rounded-md border border-control bg-ink px-3 py-2 text-base font-normal" />
      </Field>
      {reasonError && <p id="evidence-removal-error" role="alert" className="text-danger">{reasonError}</p>}
      {deleteError && <p role="alert" className="text-danger">{deleteError}</p>}
      <div className="facility-actions">
        <Button variant="secondary" onClick={() => { setRemoving(undefined); setDeleteError(''); }}>Cancelar</Button>
        <Button variant="danger" disabled={deleting} onClick={() => {
          const reason = removalReason.trim();
          if (!reason) { setReasonError('El motivo es obligatorio.'); return; }
          if (reason.length > 500) { setReasonError('El motivo no puede superar 500 caracteres.'); return; }
          void remove(removing, reason);
        }}>Confirmar retirada</Button>
      </div>
    </Modal>}
  </>;
}

function Preview({ api, source, id, expire, entry }: Props & { entry: Evidence }) {
  const load = useCallback((signal: AbortSignal) => api.content(source, id, entry.id, signal),
    [api, source, id, entry.id]);
  const media = useEvidence(load, expire);
  if (media.feedback) return media.feedback;
  return media.data && <Player file={media.data} entry={entry} failed={media.failed} />;
}

function Player({ file, entry, failed }: { file: Blob; entry: Evidence; failed: () => void }) {
  const ref = useCallback((element: HTMLImageElement | HTMLVideoElement | null) => {
    if (!element) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const attrs = { ref, onError: failed, className: 'max-h-80 w-full rounded-md object-contain' };
  return entry.type === 'SELECTED_CLIP'
    ? <video {...attrs} controls playsInline aria-label={labels[entry.type]} />
    : <img {...attrs} alt={labels[entry.type]} />;
}
