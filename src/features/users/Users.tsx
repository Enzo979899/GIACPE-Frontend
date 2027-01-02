import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { EmptyState, FilterBar, MasterDetail, StatusBadge, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import { useEffect, useRef, useState } from 'react';

import type { FormEvent } from 'react';
import { HttpError, conflictMessage } from '../../shared/errors.ts';
import { roles } from './users.ts';
import type { Access, Invitation as InvitationData, User, UsersPort } from './users.ts';

const roleNames = { FIELD_OFFICER: 'Efectivo de campo', MANAGER: 'Gestor', GLOBAL_ADMIN: 'Administrador global' };
function accountState(user: User) {
  return user.activationStatus === 'PENDING' ? 'Pendiente de activación' : user.enabled ? 'Habilitada' : 'Deshabilitada';
}

type UserDetailProps = {
  user: User;
  ownAccount: boolean;
  busy: boolean;
  onChangeAccess: (id: string, access: Access) => void;
  onArchive: () => void;
  onSelectPending: (id: string) => void;
};

type Listing = { loading?: boolean; error?: boolean; users?: User[] };

function RoleSelect({ defaultValue = '', placeholder = false }) {
  return (
    <Field label="Rol">
      <select name="role" defaultValue={defaultValue} required>
        {placeholder && <option value="">Selecciona un rol</option>}
        {roles.map((role) => <option key={role} value={role}>{roleNames[role]}</option>)}
      </select>
    </Field>
  );
}

function UserDetail({ user, ownAccount, busy, onArchive, onChangeAccess, onSelectPending }: UserDetailProps) {
  const [deactivation, setDeactivation] = useState<Access>();
  const pending = user.activationStatus === 'PENDING';
  const state = accountState(user);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const role = roles.find((option) => option === data.get('role'));
    if (!role || busy) return;
    const access = { role, enabled: data.has('enabled') };
    if (user.enabled && !access.enabled) setDeactivation(access);
    else onChangeAccess(user.id, access);
  }

  return (
    <section aria-label="Detalle de usuario" className="space-y-4">
      <div>
        <h3 className="text-xl">{user.name}</h3>
        <p>{user.email}</p>
        <p className="text-sm text-muted">{[roleNames[user.role], state, ownAccount && 'Tu cuenta'].filter(Boolean).join(' · ')}</p>
      </div>
      {pending && (
        <Button variant="secondary" disabled={busy} onClick={() => onSelectPending(user.id)}>
          Renovar invitación
        </Button>
      )}
      {!pending && !ownAccount && (deactivation ? (
        <div className="space-y-2">
          <p>¿Desactivar la cuenta de {user.email} con el rol {roleNames[deactivation.role]}?</p>
          <p>Perderá el acceso. Sus intervenciones pueden quedar sin responsable y sus solicitudes pendientes pueden cancelarse.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" disabled={busy} onClick={() => {
              onChangeAccess(user.id, deactivation);
              setDeactivation(undefined);
            }}>Confirmar desactivación</Button>
            <Button variant="secondary" disabled={busy} onClick={() => setDeactivation(undefined)}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <form className="max-w-md" onSubmit={submit}>
          <RoleSelect defaultValue={user.role} />
          <label className="checkbox">
            <input name="enabled" type="checkbox" defaultChecked={user.enabled} /> Cuenta habilitada
          </label>
          <Button type="submit" disabled={busy}>Guardar cambios</Button>
        </form>
      ))}
      {!ownAccount && <div className="facility-actions">
        <ArchiveButton label={'usuario ' + user.email} disabled={busy} onConfirm={onArchive} />
      </div>}
    </section>
  );
}

function Invitation({ invitation }: { invitation: InvitationData }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const url = new URL(invitation.activationUrl);
  const link = import.meta.env.DEV && url.origin === 'http://localhost:8080' && url.pathname === '/activate'
    ? new URL(url.pathname + url.search + url.hash, window.location.origin).href
    : url.href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('Enlace copiado.');
    } catch {
      input.current?.select();
      setMessage('Enlace seleccionado. Cópialo con ⌘C o Ctrl+C.');
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-5">
      <h2>Invitación de activación</h2>
      <p>Caduca el {new Date(invitation.expiresAt).toLocaleString('es-ES')}.</p>
      <Field label="Enlace">
        <input ref={input} value={link} readOnly />
      </Field>
      <div className="facility-actions">
        <Button variant="secondary" onClick={copy}>Copiar enlace</Button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export function Users({ api, email, onSessionExpired }: { api: UsersPort; email: string; onSessionExpired: () => void }) {
  const [listing, setListing] = useState<Listing>({ loading: true });
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [invitation, setInvitation] = useState<InvitationData | null>(null);
  const [renewId, setRenewId] = useState('');
  const [query, setQuery] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [selected, select] = useState('');
  const users = listing.users ?? [];
  const matching = users.filter(user => (!role || role === user.role) &&
    (user.name + ' ' + user.email).toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
  const visible = matching.filter(user => !status || accountState(user) === status);
  const current = visible.find(user => user.id === selected) ?? visible[0];
  const renewInput = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    let active = true;
    api.list().then(
      (users) => { if (active) setListing({ users }); },
      (error) => {
        if (!active) return;
        if (error instanceof HttpError && error.status === 401) onSessionExpired();
        else setListing({ error: true });
      },
    );
    return () => { active = false; };
  }, [api, onSessionExpired]);

  async function reload() {
    setListing({ loading: true });
    try {
      setListing({ users: await api.list() });
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) throw error;
      setListing({ error: true });
    }
  }

  async function run(task: () => Promise<void>, messages: Partial<Record<number, string>> = {}) {
    if (busy) return;
    setBusy(true);
    setFeedback('');
    try {
      await task();
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) onSessionExpired();
      else {
        const message = error instanceof HttpError && error.status === 409
          ? conflictMessage(error, messages[409] ?? 'La cuenta ha cambiado. Actualiza la lista.')
          : error instanceof HttpError ? messages[error.status] : undefined;
        setFeedback(message ?? (error instanceof HttpError && error.status === 403
          ? 'No tienes permiso para realizar esta operación.' : 'No se pudo completar la operación.'));
      }
    } finally {
      setBusy(false);
    }
  }

  function showInvitation(result: InvitationData) {
    setInvitation(result);
    setRenewId(result.userId);
    setFeedback('Invitación enviada por correo.');
  }

  function preauthorize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name')).trim();
    const email = String(data.get('email')).trim();
    const role = roles.find((option) => option === data.get('role'));
    if (!role) return;
    if (!name) {
      setFeedback('Introduce el nombre del usuario.');
      return;
    }
    run(async () => {
      showInvitation(await api.preauthorize({ name, email, role }));
      form.reset();
      await reload();
    }, {
      409: 'Ya existe una cuenta con ese correo.',
      503: 'No se pudo enviar el correo. Inténtalo de nuevo',
    });
  }

  function renew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(async () => showInvitation(await api.renew(renewId)), {
      409: 'No se puede renovar la invitación de ese usuario.',
      503: 'No se pudo enviar el correo. Inténtalo de nuevo',
    });
  }

  function changeAccess(id: string, data: Access) {
    run(async () => {
      await api.changeAccess(id, data);
      setFeedback(data.enabled ? 'Acceso actualizado.' : 'Cuenta deshabilitada.');
      await reload();
    }, {
      404: 'La cuenta ya no está disponible. Actualiza la lista.',
      409: 'El cambio entra en conflicto con el estado de la cuenta o dejaría al sistema sin un administrador global activo.',
    });
  }

  return (
    <div className="work-page space-y-4">
      <WorkspaceHeader title="Usuarios">
        {!enrolling && <Button variant="secondary" disabled={busy || listing.loading} onClick={() => run(reload)}>Actualizar lista</Button>}
        <Button disabled={busy} onClick={() => {
          setEnrolling(!enrolling);
          setRenewId('');
          setInvitation(null);
          setFeedback('');
        }}>{enrolling ? 'Ver usuarios' : 'Invitar usuario'}</Button>
      </WorkspaceHeader>
      {feedback && <p role="status">{feedback}</p>}
      {listing.loading && <p role="status">Cargando usuarios…</p>}
      {listing.error && <p role="alert">No se pudo cargar la lista de usuarios.</p>}
      {!enrolling && listing.users && <>
        <div className={current?.id === selected ? 'hidden md:block' : ''}>
          <FilterBar>
            <Field label="Buscar por nombre o correo">
              <input type="search" value={query} disabled={busy} onChange={event => { setQuery(event.target.value); select(''); }} />
            </Field>
            <Field label="Filtrar por rol">
              <select value={role} disabled={busy} onChange={event => { setRole(event.target.value); select(''); }}>
                <option value="">Todos los roles</option>
                {roles.map(item => <option key={item} value={item}>{roleNames[item]}</option>)}
              </select>
            </Field>
            <SummaryFilters label="Estado de cuenta" value={status} disabled={busy}
              onChange={value => { setStatus(value); select(''); }} options={[
                { id: '', label: 'Todas', count: matching.length },
                ...['Habilitada', 'Pendiente de activación', 'Deshabilitada'].map((state, index) => ({
                  id: state, label: ['Habilitadas', 'Pendientes', 'Deshabilitadas'][index],
                  count: matching.filter(user => accountState(user) === state).length,
                })),
              ]} />
          </FilterBar>
        </div>
        <MasterDetail back="Volver a usuarios" close={() => select('')} busy={busy}
          active={current?.id === selected ? selected : undefined} placeholder="Selecciona una cuenta para consultar sus permisos."
          list={<>
            <h3>Cuentas · {visible.length}</h3>
            {!visible.length && <EmptyState>{users.length ? 'Sin coincidencias.' : 'No hay usuarios.'}</EmptyState>}
            <ul>{visible.map(user => <li key={user.id}>
              <button className="directory-row" data-row={user.id} aria-pressed={user.id === current?.id}
                disabled={busy} onClick={() => { select(user.id); setFeedback(''); }}>
                <span><strong>{user.name}</strong><small>{user.email}</small><small>{roleNames[user.role]}</small></span>
                <StatusBadge tone={user.activationStatus === 'PENDING' ? 'warning' : user.enabled ? 'positive' : 'neutral'}>
                  {accountState(user)}
                </StatusBadge>
              </button>
            </li>)}</ul>
          </>}>
          {current && <UserDetail key={current.id + current.role + current.enabled} user={current}
            ownAccount={current.email.toLowerCase() === email.toLowerCase()}
            busy={busy} onArchive={() => run(async () => {
              await api.archive(current.id);
              setFeedback('Usuario archivado.');
              select('');
              await reload();
            }, { 409: 'Comprueba el estado de la cuenta. Debe quedar al menos un administrador global activo.' })}
            onChangeAccess={changeAccess} onSelectPending={id => {
              setRenewId(id);
              setEnrolling(true);
              setInvitation(null);
              setFeedback('');
              requestAnimationFrame(() => renewInput.current?.focus());
            }} />}
        </MasterDetail>
      </>}
      {enrolling && <div className="work-scroll space-y-4">
        <div className="grid gap-6 rounded-lg border border-line bg-surface p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <h3>Preautorizar usuario</h3>
            <form onSubmit={preauthorize}>
              <Field label="Nombre">
                <input name="name" maxLength={150} required />
              </Field>
              <Field label="Correo electrónico">
                <input name="email" type="email" maxLength={255} required />
              </Field>
              <RoleSelect placeholder />
              <Button type="submit" disabled={busy || listing.loading}>Enviar invitación</Button>
            </form>
          </div>
          <div className="space-y-4">
            <h3>Renovar invitación</h3>
            <form onSubmit={renew}>
              <Field label="Usuario">
                <select ref={renewInput} value={renewId} onChange={event => { setRenewId(event.target.value); setInvitation(null); setFeedback(''); }} required>
                  <option value="">Selecciona un usuario</option>
                  {listing.users?.filter(user => user.activationStatus !== 'ACTIVATED').map(user =>
                    <option key={user.id} value={user.id}>{user.name} · {user.email}</option>)}
                </select>
              </Field>
              <Button type="submit" disabled={busy}>Enviar invitación</Button>
            </form>
          </div>
        </div>
        {invitation && <Invitation key={invitation.activationUrl} invitation={invitation} />}
      </div>}
    </div>
  );
}
