import { PlansPage } from './features/console/PlansPage.tsx';
import { NotificationCenter } from './features/notifications/NotificationCenter.tsx';
import type { NotificationPort } from './features/notifications/notifications.ts';
import { ArchivePage } from './features/archive/ArchivePage.tsx';
import type { ArchivePort } from './features/archive/archive.ts';
import type { EvidencePort } from './features/evidence/evidence.ts';
import type { IncidentPort } from './features/incidents/incidents.ts';
import type { ReviewPort } from './features/review/review.ts';
import type { AttentionPort } from './features/operations/activeAttention.ts';
import type { FloorPlansPort } from './features/console/floorPlans.ts';
import { Button } from './shared/ui/Button.tsx';
import { ConsolePage } from './features/console/ConsolePage.tsx';
import { useCallback, useEffect, useState } from 'react';
import logo from './assets/giacpe.png';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import { ZonesPage } from './features/zones/ZonesPage.tsx';
import { CamerasPage } from './features/cameras/CamerasPage.tsx';
import type { ZonesPort } from './features/zones/zones.ts';
import type { CamerasPort } from './features/cameras/cameras.ts';
import { Users } from './features/users/Users.tsx';
import { PrimaryZonePage } from './features/users/PrimaryZonePage.tsx';
import type { PrimaryZonesPort, UsersPort } from './features/users/users.ts';
import { Login } from './features/auth/Login.tsx';

import { HttpError } from './shared/errors.ts';
import type { Credentials, Session, SessionPort } from './features/auth/session.ts';

export function App({ notifications, archive, evidence, incidents, review, attention, plans, session, zones, cameras, users, primaryZones }: {
  archive: ArchivePort;
  evidence: EvidencePort;
  incidents: IncidentPort;
  review: ReviewPort;
  notifications: NotificationPort;
  attention: AttentionPort;
  plans: FloorPlansPort;
  session: SessionPort; zones: ZonesPort; cameras: CamerasPort; users: UsersPort; primaryZones: PrimaryZonesPort;
}) {
  const [user, setUser] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { pathname, state } = useLocation();
  const canEditFacility = user?.roles.includes('ROLE_GLOBAL_ADMIN') ?? false;
  const canViewFacility = canEditFacility || Boolean(user?.roles.includes('ROLE_MANAGER'));

  const canViewCases = canViewFacility || user?.roles.includes('ROLE_FIELD_OFFICER');

  const expireSession = useCallback(() => {
    setUser(null);
    setMessage('La sesión ha caducado. Vuelve a entrar.');
  }, []);

  useEffect(() => {
    if (!checking) return;
    let current = true;
    session.current().then(account => {
      if (current) setUser(account);
    }, error => {
      if (current) setSessionError(error instanceof HttpError && error.status === 403
        ? 'Acceso denegado. No se pudo recuperar la sesión.'
        : 'No se pudo comprobar la sesión. Comprueba que GIACPE está en marcha.');
    }).finally(() => {
      if (current) setChecking(false);
    });
    return () => { current = false; };
  }, [checking, session]);

  async function signIn(credentials: Credentials) {
    setBusy(true);
    setMessage('');
    try {
      await session.signIn(credentials);
      const account = await session.current();
      setUser(account);
      if (!account) setMessage('No se pudo iniciar la sesión.');
    } catch (error) {
      setMessage(error instanceof HttpError && error.status === 401
        ? 'Credenciales incorrectas o cuenta sin activar.'
        : 'No se pudo iniciar sesión. Comprueba que GIACPE está en marcha.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setMessage('');
    try {
      await session.signOut();
      setUser(null);
      setMessage('Sesión cerrada.');
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) expireSession();
      else setMessage('No se pudo cerrar la sesión.');
    } finally {
      setBusy(false);
    }
  }

  const width = canViewFacility && pathname === '/' ? 'max-w-[112rem]' : 'max-w-3xl';

  return (
    <main className={`mx-auto w-full space-y-5 wrap-anywhere px-4 sm:px-6 ${user ? width + ' py-5' : 'max-w-md py-[12vh]'}`}>
      <header className={user ? 'flex flex-wrap items-center justify-between gap-4' : ''}>
        <h1><img src={logo} alt="GIACPE" className={user ? 'w-36' : 'mx-auto w-44'} /></h1>
        {user && (
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <h2 className="text-sm">Mi sesión</h2>
              <p className="text-xs text-muted">{user.email} · {user.roles.filter((role) => role.startsWith('ROLE_')).join(', ')}</p>
            </div>
            <NotificationCenter key={user.email} api={notifications} expire={expireSession} />
            <details className="account-menu">
              <summary>Menú</summary>
              <nav aria-label="Menú de cuenta">
                {canViewCases && <NavLink to="/archivo">Archivo de casos</NavLink>}
                {pathname === '/archivo' && <NavLink to="/">Consola</NavLink>}
                {canEditFacility && <NavLink to="/usuarios">Usuarios</NavLink>}
                <Button variant="secondary" disabled={busy} onClick={signOut}>Cerrar sesión</Button>
              </nav>
            </details>
          </div>
        )}
      </header>
      {canViewFacility && <nav aria-label="Recinto" className="facility-actions">
        <NavLink to="/">Consola</NavLink>
        <NavLink to="/zonas">Zonas</NavLink>
        <NavLink to="/camaras">Cámaras</NavLink>
        {canEditFacility && <NavLink to="/planos">Planos</NavLink>}
        <NavLink to="/zonas-principales">Zona principal de efectivos</NavLink>
      </nav>}
      {user && !canViewCases && <p role="alert">Tu cuenta no tiene acceso a la consola.</p>}
      {canViewCases && state?.denied && <p role="alert">No tienes permiso para acceder a esa sección.</p>}
      {message && <p role="status">{message}</p>}
      {checking && <p role="status">Comprobando sesión…</p>}
      {sessionError && (
        <>
          <p role="alert">{sessionError}</p>
          <Button variant="secondary" onClick={() => {
            setChecking(true);
            setSessionError('');
          }}>Volver a comprobar</Button>
        </>
      )}
      {!checking && !sessionError && (
        <>
          <Routes>
            <Route path="/" element={
              !user ? <Login busy={busy} onSignIn={signIn} /> :
                (canViewFacility || user.roles.includes('ROLE_FIELD_OFFICER')) &&
                  <ConsolePage evidence={evidence} key={user.email + canViewFacility} central={canViewFacility} incidents={incidents} review={review} attention={attention} plans={plans} zones={zones} cameras={cameras} onExpired={expireSession} />
            } />
            {canViewCases && <Route path="/archivo" element={<ArchivePage api={archive} admin={canEditFacility}
              central={canViewFacility} expire={expireSession} />} />}
            {user && canEditFacility && <Route path="/usuarios" element={<Users api={users} email={user.email} onSessionExpired={expireSession} />} />}
            {canViewFacility && <>
              <Route path="/zonas-principales" element={<PrimaryZonePage api={primaryZones} zones={zones} onExpired={expireSession} />} />
              <Route path="/zonas" element={<ZonesPage api={zones} canEdit={canEditFacility} onExpired={expireSession} />} />
              <Route path="/camaras" element={<CamerasPage api={cameras} zonesApi={zones} canEdit={canEditFacility} onExpired={expireSession} />} />
              {canEditFacility && <Route path="/planos" element={<PlansPage cameras={cameras} zones={zones} api={plans} onExpired={expireSession} />} />}
            </>}
            <Route path="*" element={<Navigate to="/" replace state={{
              denied: Boolean(user) && ['/archivo', '/usuarios', '/zonas', '/camaras', '/zonas-principales', '/planos'].includes(pathname),
            }} />} />
          </Routes>
        </>
      )}
    </main>
  );
}
