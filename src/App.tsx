import { PlansPage } from './features/console/PlansPage.tsx';
import { NotificationCenter } from './features/notifications/NotificationCenter.tsx';
import { isCaseTarget, type NotificationPort } from './features/notifications/notifications.ts';
import { ArchivePage } from './features/archive/ArchivePage.tsx';
import type { ArchivePort } from './features/archive/archive.ts';
import type { EvidencePort } from './features/evidence/evidence.ts';
import type { IncidentPort } from './features/incidents/incidents.ts';
import type { ReviewPort } from './features/review/review.ts';
import type { AttentionPort } from './features/operations/activeAttention.ts';
import type { PlansPort } from './features/console/plans.ts';
import { Modal } from './shared/ui/Modal.tsx';
import { Button } from './shared/ui/Button.tsx';
import { ConsolePage } from './features/console/ConsolePage.tsx';
import { useCallback, useEffect, useState } from 'react';
import logo from './assets/giacpe.png';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import { CamerasPage } from './features/cameras/CamerasPage.tsx';
import type { CamerasPort } from './features/cameras/cameras.ts';
import { Users } from './features/users/Users.tsx';
import { PlanAssignmentsPage } from './features/users/PlanAssignmentsPage.tsx';
import type { PlanAssignmentsPort, UsersPort } from './features/users/users.ts';
import { Login } from './features/auth/Login.tsx';

import { HttpError } from './shared/errors.ts';
import type { Credentials, Session, SessionPort } from './features/auth/session.ts';
import type { VideoAnalysisPort } from './features/video-analysis/videoAnalysis.ts';
import { VideoAnalysisPage } from './features/video-analysis/VideoAnalysisPage.tsx';

export function App({ notifications, archive, evidence, incidents, review, attention, plans, session, cameras, users, planAssignments, videoAnalysis }: {
  archive: ArchivePort;
  evidence: EvidencePort;
  incidents: IncidentPort;
  review: ReviewPort;
  notifications: NotificationPort;
  attention: AttentionPort;
  plans: PlansPort;
  session: SessionPort; cameras: CamerasPort; users: UsersPort; planAssignments: PlanAssignmentsPort;
  videoAnalysis: VideoAnalysisPort;
}) {
  const [user, setUser] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [logout, setLogout] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname, state, key } = useLocation();
  const target = isCaseTarget(state?.target) ? state.target : undefined;
  const canEditFacility = user?.roles.includes('ROLE_GLOBAL_ADMIN') ?? false;
  const canViewFacility = canEditFacility || Boolean(user?.roles.includes('ROLE_MANAGER'));

  const canViewCases = canViewFacility || user?.roles.includes('ROLE_FIELD_OFFICER');

  const expireSession = useCallback(() => {
    setMenuOpen(false);
    setLogout(false);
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
    setLogout(false);
    setBusy(true);
    setMessage('');
    try {
      await session.signOut();
      setMenuOpen(false);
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
    <main className={`mx-auto w-full space-y-3 wrap-anywhere px-4 sm:px-6 md:space-y-4 ${user ? 'app-shell max-w-[112rem] py-3 md:py-4' : 'max-w-md py-[12vh]'}`}
      onKeyDown={event => {
        if (menuOpen && event.key === 'Escape') {
          setMenuOpen(false);
          document.getElementById('sections-toggle')?.focus();
        }
      }}>
      {menuOpen && <div aria-hidden="true" className="fixed inset-0 z-30 md:hidden" onClick={() => setMenuOpen(false)} />}
      {user && logout && <Modal title="Cerrar sesión" close={() => setLogout(false)}>
        <p>¿Seguro que quieres cerrar la sesión?</p>
        <div className="facility-actions"><Button variant="danger" disabled={busy} onClick={signOut}>Cerrar sesión</Button></div>
      </Modal>}
      <header className={user ? 'relative z-40 flex flex-wrap items-center gap-2 bg-ink md:gap-4' : ''}>
        <h1 className="mr-auto">{user ? <Link to="/" onClick={() => setMenuOpen(false)}><img src={logo} alt="GIACPE" className="w-28 md:w-36" /></Link>
          : <img src={logo} alt="GIACPE" className="mx-auto w-44" />}</h1>
        {user && <>
          <NotificationCenter key={user.email} central={canViewFacility} api={notifications} expire={expireSession} />
          <Button id="sections-toggle" variant="secondary" className="md:hidden" aria-label="Secciones y sesión"
            aria-controls={canViewCases ? 'session principal' : 'session'} aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="2">
              <path d={menuOpen ? 'M5 5l14 14M19 5L5 19' : 'M3 5h18M3 12h18M3 19h18'} />
            </svg>
          </Button>
          <div id="session" className={`w-full items-center justify-between gap-3 md:flex md:w-auto ${menuOpen ? 'flex' : 'hidden'}`}>
            <div className="min-w-0">
              <h2 className="text-sm">Mi sesión</h2>
              <p className="text-sm text-muted">{user.email}</p>
            </div>
            <Button className="shrink-0" variant="secondary" disabled={busy} aria-haspopup="dialog" onClick={() => setLogout(true)}>Cerrar sesión</Button>
          </div>
        </>}
      </header>
      {canViewCases && <nav id="principal" aria-label="Principal" onClick={() => setMenuOpen(false)}
        className={`main-nav relative z-40 flex-col items-stretch md:flex md:flex-row md:items-center ${menuOpen ? '' : 'hidden'}`}>
        <NavLink to="/" end>{canViewFacility ? 'Consola' : 'Mis incidencias'}</NavLink>
        {canViewFacility && <>
          <NavLink to="/planos">Recinto</NavLink>
          <NavLink to="/asignaciones">Efectivos</NavLink>
        </>}
        <NavLink to="/archivo">Archivo</NavLink>
        {canViewFacility && <NavLink to="/analisis-video">Análisis de vídeo</NavLink>}
        {canEditFacility && <NavLink to="/usuarios">Usuarios</NavLink>}
      </nav>}
      {canViewFacility && (pathname === '/planos' || pathname.startsWith('/planos/')) &&
        <nav className="main-nav" aria-label="Gestión de planos">
          <NavLink to="/planos" end>Planos</NavLink>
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
                  <ConsolePage evidence={evidence} key={user.email + canViewFacility + (target ? key : '')} target={target?.scope === 'ACTIVE' ? target : undefined} central={canViewFacility} admin={canEditFacility} incidents={incidents} review={review} attention={attention} plans={plans} cameras={cameras} videoAnalysis={videoAnalysis} onExpired={expireSession} />
            } />
            {canViewCases && <Route path="/archivo" element={<ArchivePage key={target ? key : ''} target={target?.scope === 'ARCHIVED' ? target : undefined} api={archive} reports={incidents} evidence={evidence} admin={canEditFacility}
              central={canViewFacility} expire={expireSession} />} />}
            {user && canEditFacility && <Route path="/usuarios" element={<Users api={users} email={user.email} onSessionExpired={expireSession} />} />}
            {canViewFacility && <Route path="/analisis-video" element={<VideoAnalysisPage api={videoAnalysis} cameras={cameras} canUpload={canEditFacility} onExpired={expireSession} />} />}
            {canViewFacility && <>
              <Route path="/asignaciones" element={<PlanAssignmentsPage plans={plans} api={planAssignments} onExpired={expireSession} />} />
              <Route path="/camaras" element={<Navigate to="/planos/camaras" replace />} />
              <Route path="/planos/camaras" element={<CamerasPage api={cameras} canEdit={canEditFacility} onExpired={expireSession} />} />
              <Route path="/planos" element={<PlansPage canEdit={canEditFacility} cameras={cameras} api={plans} onExpired={expireSession} />} />
            </>}
            <Route path="*" element={<Navigate to="/" replace state={{
              denied: Boolean(user) && ['/archivo', '/usuarios', '/camaras', '/asignaciones', '/planos', '/planos/camaras', '/analisis-video'].includes(pathname),
            }} />} />
          </Routes>
        </>
      )}
    </main>
  );
}
