import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router';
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

export function App({ session, zones, cameras, users, primaryZones }: {
  session: SessionPort; zones: ZonesPort; cameras: CamerasPort; users: UsersPort; primaryZones: PrimaryZonesPort;
}) {
  const [user, setUser] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionError, setSessionError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const canEditFacility = user?.roles.includes('ROLE_GLOBAL_ADMIN') ?? false;
  const canViewFacility = canEditFacility || Boolean(user?.roles.includes('ROLE_MANAGER'));

  const expireSession = useCallback(() => {
    setUser(null);
    setMessage('La sesión ha caducado. Vuelve a entrar.');
  }, []);

  const checkSession = useCallback(() => {
    session.current().then(setUser, () => setSessionError(true)).finally(() => setChecking(false));
  }, [session]);

  useEffect(() => { checkSession(); }, [checkSession]);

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

  return (
    <main>
      <h1>GIACPE</h1>
      {message && <p role="status">{message}</p>}
      {checking && <p role="status">Comprobando sesión…</p>}
      {sessionError && (
        <>
          <p role="alert">No se pudo comprobar la sesión. Comprueba que GIACPE está en marcha.</p>
          <button type="button" onClick={() => {
            setChecking(true);
            setSessionError(false);
            void checkSession();
          }}>Volver a comprobar</button>
        </>
      )}
      {!checking && !sessionError && (
        <>
          {user && (
            <>
              <h2>Mi sesión</h2>
              <p>{user.email} · {user.roles.filter((role) => role.startsWith('ROLE_')).join(', ')}</p>
              <details className="account-menu">
                <summary>Menú</summary>
                <nav aria-label="Menú de cuenta">
                  {canEditFacility && <Link to="/usuarios">Usuarios</Link>}
                  <button type="button" disabled={busy} onClick={signOut}>Cerrar sesión</button>
                </nav>
              </details>
              {canViewFacility && <nav aria-label="Recinto" className="facility-actions">
                <Link to="/zonas">Zonas</Link>
                <Link to="/camaras">Cámaras</Link>
                <Link to="/zonas-principales">Zona principal de efectivos</Link>
              </nav>}
            </>
          )}
          <Routes>
            <Route path="/" element={user ? null : <Login busy={busy} onSignIn={signIn} />} />
            {user && canEditFacility && <Route path="/usuarios" element={<Users api={users} email={user.email} onSessionExpired={expireSession} />} />}
            {canViewFacility && <>
              <Route path="/zonas-principales" element={<PrimaryZonePage api={primaryZones} zones={zones} onExpired={expireSession} />} />
              <Route path="/zonas" element={<ZonesPage api={zones} canEdit={canEditFacility} onExpired={expireSession} />} />
              <Route path="/camaras" element={<CamerasPage api={cameras} zonesApi={zones} canEdit={canEditFacility} onExpired={expireSession} />} />
            </>}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </>
      )}
    </main>
  );
}
