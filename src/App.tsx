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
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import { FloorsPage } from './features/console/FloorsPage.tsx';
import { CamerasPage } from './features/cameras/CamerasPage.tsx';
import type { CamerasPort } from './features/cameras/cameras.ts';
import { Users } from './features/users/Users.tsx';
import { FloorAssignmentsPage } from './features/users/FloorAssignmentsPage.tsx';
import type { FloorAssignmentsPort, UsersPort } from './features/users/users.ts';
import { Login } from './features/auth/Login.tsx';

import { HttpError } from './shared/errors.ts';
import type { Credentials, Session, SessionPort } from './features/auth/session.ts';
import type { VideoAnalysisPort } from './features/video-analysis/videoAnalysis.ts';
import { VideoAnalysisPage } from './features/video-analysis/VideoAnalysisPage.tsx';

export function App({ notifications, archive, evidence, incidents, review, attention, plans, session, cameras, users, floorAssignments, videoAnalysis }: {
  archive: ArchivePort;
  evidence: EvidencePort;
  incidents: IncidentPort;
  review: ReviewPort;
  notifications: NotificationPort;
  attention: AttentionPort;
  plans: FloorPlansPort;
  session: SessionPort; cameras: CamerasPort; users: UsersPort; floorAssignments: FloorAssignmentsPort;
  videoAnalysis: VideoAnalysisPort;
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

  return (
    <main className={`mx-auto w-full space-y-5 wrap-anywhere px-4 sm:px-6 ${user ? 'max-w-[112rem] py-5' : 'max-w-md py-[12vh]'}`}>
      <header className={user ? 'flex flex-wrap items-center justify-between gap-4' : ''}>
        <h1>{user ? <Link to="/"><img src={logo} alt="GIACPE" className="w-36" /></Link>
          : <img src={logo} alt="GIACPE" className="mx-auto w-44" />}</h1>
        {user && <div className="session-controls">
          <Button variant="secondary" disabled={busy} onClick={signOut}>Cerrar sesión</Button>
          <div className="min-w-0">
            <h2 className="text-sm">Mi sesión</h2>
            <p className="text-sm text-muted">{user.email}</p>
          </div>
          <NotificationCenter key={user.email} api={notifications} expire={expireSession} />
        </div>}
      </header>
      {canViewCases && <nav aria-label="Principal" className="main-nav">
        <NavLink to="/" end>{canViewFacility ? 'Consola' : 'Mis incidencias'}</NavLink>
        {canViewFacility && <>
          <NavLink to="/planos" end className={pathname.startsWith('/planos/') ? 'border-mint bg-selected' : undefined}>Planos</NavLink>
          <NavLink to="/asignaciones">Asignación de efectivos a plantas</NavLink>
        </>}
        <NavLink to="/archivo">Archivo de casos</NavLink>
        {canViewFacility && <NavLink to="/analisis-video">Análisis de vídeo</NavLink>}
        {canEditFacility && <NavLink to="/usuarios">Usuarios</NavLink>}
      </nav>}
      {canViewFacility && (pathname === '/planos' || pathname.startsWith('/planos/')) &&
        <nav className="main-nav" aria-label="Gestión de planos">
          <Link to="/planos">Planos del recinto</Link>
          <NavLink to="/planos/plantas">Plantas</NavLink>
          <NavLink to="/planos/camaras">Cámaras</NavLink>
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
                  <ConsolePage evidence={evidence} key={user.email + canViewFacility} central={canViewFacility} admin={canEditFacility} incidents={incidents} review={review} attention={attention} plans={plans} cameras={cameras} onExpired={expireSession} />
            } />
            {canViewCases && <Route path="/archivo" element={<ArchivePage api={archive} reports={incidents} evidence={evidence} admin={canEditFacility}
              central={canViewFacility} expire={expireSession} />} />}
            {user && canEditFacility && <Route path="/usuarios" element={<Users api={users} email={user.email} onSessionExpired={expireSession} />} />}
            {canViewFacility && <Route path="/analisis-video" element={<VideoAnalysisPage api={videoAnalysis} cameras={cameras} canUpload={canEditFacility} onExpired={expireSession} />} />}
            {canViewFacility && <>
              <Route path="/asignaciones" element={<FloorAssignmentsPage plans={plans} api={floorAssignments} onExpired={expireSession} />} />
              <Route path="/plantas" element={<Navigate to="/planos/plantas" replace />} />
              <Route path="/planos/plantas" element={<FloorsPage api={plans} canEdit={canEditFacility} onExpired={expireSession} />} />
              <Route path="/camaras" element={<Navigate to="/planos/camaras" replace />} />
              <Route path="/planos/camaras" element={<CamerasPage api={cameras} canEdit={canEditFacility} onExpired={expireSession} />} />
              <Route path="/planos" element={<PlansPage canEdit={canEditFacility} cameras={cameras} api={plans} onExpired={expireSession} />} />
            </>}
            <Route path="*" element={<Navigate to="/" replace state={{
              denied: Boolean(user) && ['/archivo', '/usuarios', '/plantas', '/camaras', '/asignaciones', '/planos', '/planos/plantas', '/planos/camaras', '/analisis-video'].includes(pathname),
            }} />} />
          </Routes>
        </>
      )}
    </main>
  );
}
