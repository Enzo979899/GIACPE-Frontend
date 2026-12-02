import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { Login } from './features/auth/Login.tsx';

import { HttpError } from './shared/errors.ts';
import type { Credentials, Session, SessionPort } from './features/auth/session.ts';

export function App({ session }: { session: SessionPort }) {
  const [user, setUser] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionError, setSessionError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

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
                  <button type="button" disabled={busy} onClick={signOut}>Cerrar sesión</button>
                </nav>
              </details>
            </>
          )}
          <Routes>
            <Route path="/" element={user ? null : <Login busy={busy} onSignIn={signIn} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </>
      )}
    </main>
  );
}
