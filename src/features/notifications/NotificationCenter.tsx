import { Link } from 'react-router';
import { isCaseTarget } from './notifications.ts';
import { useCallback, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import { Modal } from '../../shared/ui/Modal.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { usePolling, type Load, type Snapshot } from '../../shared/usePolling.ts';
import type { Notice, NotificationPort } from './notifications.ts';

export function NotificationCenter({ api, expire, central }: { central: boolean; api: NotificationPort; expire: () => void }) {
  const [open, setOpen] = useState(false);
  const [inbox, setInbox] = useState<Snapshot<Notice[]>>({});
  const [saving, setSaving] = useState<string>();
  const [failure, setFailure] = useState('');
  const refresh = useCallback((load: Load) => load(api.inbox, setInbox), [api]);
  const { busy, reload } = usePolling(refresh, expire);
  const pending = inbox.data?.filter(item => item.readStatus === 'PENDING').length;

  async function markRead(id: string) {
    setSaving(id);
    setFailure('');
    try {
      await api.markRead(id);
      setInbox(previous => ({ ...previous, data: previous.data?.map(item =>
        item.id === id ? { ...item, readStatus: 'READ' } : item) }));
      reload();
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) return expire();
      setFailure('No se pudo registrar la lectura.');
      reload();
    } finally {
      setSaving(undefined);
    }
  }

  return <>
    <Button variant="secondary" className="flex items-center gap-2 whitespace-nowrap max-md:px-2" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current md:hidden" strokeWidth="2">
        <path d="M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3z M9 20q3 3 6 0" />
      </svg>
      <span className="max-md:sr-only">Notificaciones</span>{' '}
      {pending !== undefined && <span className="rounded-full bg-mint px-2 py-0.5 text-ink">
        {pending}<span className="sr-only"> {pending === 1 ? 'pendiente' : 'pendientes'}</span>
      </span>}
      {inbox.error && <span className="ml-2 text-danger" title={inbox.error}>!</span>}
    </Button>
    {open && <Modal title="Notificaciones" close={() => setOpen(false)}>
      {failure && <p role="alert">{failure}</p>}
      {inbox.error && <div className="mt-4 flex items-center justify-between gap-2">
        <p role="alert">{inbox.error}</p>
        <Button disabled={busy} onClick={reload}>Reintentar</Button>
      </div>}
      {!inbox.data && busy && <p role="status">Cargando avisos…</p>}
      {inbox.data?.length === 0 && <p className="mt-4 text-muted">No tienes notificaciones.</p>}
      <ul className="mt-4 space-y-3">
        {inbox.data?.map(item => {
          const unread = item.readStatus === 'PENDING';
          return <li key={item.id} className="space-y-2 rounded-lg border border-line bg-ink p-4">
            <div className="flex flex-wrap justify-between gap-1 text-sm text-muted">
              <strong className={unread ? 'text-mint' : ''}>{unread ? 'Pendiente' : 'Leída'}</strong>
              <time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString('es-ES')}</time>
            </div>
            <p>{item.description}</p>
            {isCaseTarget(item.target) && (central || item.target.type === 'INCIDENT') &&
              <Link className="mr-3 inline-flex min-h-11 items-center font-medium text-mint hover:underline"
                state={{ target: item.target }} to={item.target.scope === 'ACTIVE' ? '/' : '/archivo'}
                onClick={() => setOpen(false)}>
                {item.target.scope === 'ACTIVE' ? 'Abrir caso' : 'Ver en archivo'}
              </Link>}
            {unread && <Button disabled={!!saving} onClick={() => markRead(item.id)}>
              {saving === item.id ? 'Guardando…' : 'Marcar como leída'}
            </Button>}
          </li>;
        })}
      </ul>
    </Modal>}
  </>;
}
