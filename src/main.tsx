import { notificationApi } from './features/notifications/notificationApi.ts';
import { evidenceApi } from './features/evidence/evidenceApi.ts';
import { archiveApi } from './features/archive/archiveApi.ts';
import { incidentApi } from './features/incidents/incidentApi.ts';
import { reviewApi } from './features/review/reviewApi.ts';
import { attentionApi } from './features/operations/attentionApi.ts';
import { plansApi } from './features/console/plansApi.ts';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import { sessionApi } from './features/auth/sessionApi.ts';
import { camerasApi } from './features/cameras/camerasApi.ts';
import { usersApi } from './features/users/usersApi.ts';
import { planAssignmentsApi } from './features/users/planAssignmentsApi.ts';
import { videoAnalysisApi } from './features/video-analysis/videoAnalysisApi.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Falta el contenedor de GIACPE.');

createRoot(root).render(
  <BrowserRouter>
    <App notifications={notificationApi} archive={archiveApi} evidence={evidenceApi} incidents={incidentApi} review={reviewApi} attention={attentionApi} plans={plansApi} session={sessionApi} cameras={camerasApi} users={usersApi} planAssignments={planAssignmentsApi} videoAnalysis={videoAnalysisApi} />
  </BrowserRouter>,
);
