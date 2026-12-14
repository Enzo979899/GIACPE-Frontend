import { floorPlansApi } from './features/console/floorPlansApi.ts';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import { sessionApi } from './features/auth/sessionApi.ts';
import { zonesApi } from './features/zones/zonesApi.ts';
import { camerasApi } from './features/cameras/camerasApi.ts';
import { usersApi } from './features/users/usersApi.ts';
import { primaryZonesApi } from './features/users/primaryZonesApi.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Falta el contenedor de GIACPE.');

createRoot(root).render(
  <BrowserRouter>
    <App plans={floorPlansApi} session={sessionApi} zones={zonesApi} cameras={camerasApi} users={usersApi} primaryZones={primaryZonesApi} />
  </BrowserRouter>,
);
