import { ArchiveButton } from '../../shared/ui/ArchiveButton.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import { useEffect, useRef, useState } from 'react';

import type { FormEvent } from 'react';
import { HttpError, conflictMessage } from '../../shared/errors.ts';
import { roles } from './users.ts';
import type { Access, Invitation as InvitationData, User, UsersPort } from './users.ts';

type UserRowProps = {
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
        {roles.map((role) => <option key={role}>{role}</option>)}
      </select>
    </Field>
  );
}

function UserRow({ user, ownAccount, busy, onArchive, onChangeAccess, onSelectPending }: UserRowProps) {
  const [deactivation, setDeactivation] = useState<Access>();
  const pending = user.activationStatus === 'PENDING';
  const state = pending ? 'Pendiente de activación' : (user.enabled ? 'Habilitada' : 'Deshabilitada');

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
    <li className="user">
      <h3>{user.name}</h3>
      <p>{user.email}</p>
      <p>{[user.role, state, ownAccount && 'Tu cuenta'].filter(Boolean).join(' · ')}</p>
      {pending && (
        <Button variant="secondary" disabled={busy} onClick={() => onSelectPending(user.id)}>
          Seleccionar para renovar invitación
        </Button>
      )}
      {!pending && !ownAccount && (deactivation ? (
        <div className="space-y-2">
          <p>¿Desactivar la cuenta de {user.email} con el rol {deactivation.role}?</p>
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
        <form onSubmit={submit}>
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
    </li>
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
    <section>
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
  const visible = listing.users?.filter(user => user.name.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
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
    setFeedback('Invitación generada.');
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
    }, { 409: 'Ya existe una cuenta con ese correo.' });
  }

  function renew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(async () => showInvitation(await api.renew(renewId)), {
      409: 'No se puede renovar la invitación de ese usuario.',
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
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Usuarios</h2>
        <div className="facility-actions">
          <Button disabled={busy} onClick={() => {
            setEnrolling(!enrolling);
            setRenewId('');
            setInvitation(null);
            setFeedback('');
          }}>{enrolling ? 'Ver usuarios' : 'Preautorizar o renovar'}</Button>
          {!enrolling && <Button variant="secondary" disabled={busy || listing.loading} onClick={() => run(reload)}>Actualizar lista</Button>}
        </div>
      </div>
      <p role="status">{feedback}</p>
      {listing.loading && <p role="status">Cargando usuarios…</p>}
      {listing.error && <p role="alert">No se pudo cargar la lista de usuarios.</p>}
      {!enrolling && <>
        <Field label="Buscar por nombre">
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
        </Field>
        {visible?.length === 0 && !!listing.users?.length && <p>Sin coincidencias.</p>}
        {listing.users?.length === 0 && <p>No hay usuarios.</p>}
        {visible && visible.length > 0 && (
          <ul className="user-list">
            {visible.map((user) => (
              <UserRow key={user.id + user.role + user.enabled} user={user} ownAccount={user.email.toLowerCase() === email.toLowerCase()}
                busy={busy} onArchive={() => run(async () => {
                  await api.archive(user.id);
                  setFeedback('Usuario archivado.');
                  await reload();
                }, { 409: 'Comprueba el estado de la cuenta. Debe quedar al menos un administrador global activo.' })}
                onChangeAccess={changeAccess} onSelectPending={(id) => {
                  setRenewId(id);
                  setEnrolling(true);
                  requestAnimationFrame(() => renewInput.current?.focus());
                }} />
            ))}
          </ul>
        )}
      </>}
      {enrolling && <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <h3>Preautorizar usuario</h3>
          <form className="compact-form" onSubmit={preauthorize}>
            <Field label="Nombre">
              <input name="name" maxLength={150} required />
            </Field>
            <Field label="Correo electrónico">
              <input name="email" type="email" maxLength={255} required />
            </Field>
            <RoleSelect placeholder />
            <Button type="submit" disabled={busy || listing.loading}>Generar invitación</Button>
          </form>
        </div>
        <div className="space-y-4">
          <h3>Renovar invitación</h3>
          <form className="compact-form" onSubmit={renew}>
            <Field label="Usuario">
              <select ref={renewInput} value={renewId} onChange={event => setRenewId(event.target.value)} required>
                <option value="">Selecciona un usuario</option>
                {listing.users?.filter(user => user.activationStatus !== 'ACTIVATED').map(user =>
                  <option key={user.id} value={user.id}>{user.name} · {user.email}</option>)}
              </select>
            </Field>
            <Button type="submit" disabled={busy}>Renovar enlace</Button>
          </form>
        </div>
      </div>}
      {invitation && <Invitation key={invitation.activationUrl} invitation={invitation} />}
    </Panel>
  );
}
