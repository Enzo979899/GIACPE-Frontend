import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import { sessionApi } from './features/auth/sessionApi.ts';
import { zonesApi } from './features/zones/zonesApi.ts';
import { camerasApi } from './features/cameras/camerasApi.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Falta el contenedor de GIACPE.');

createRoot(root).render(
  <BrowserRouter>
    <App session={sessionApi} zones={zonesApi} cameras={camerasApi} />
  </BrowserRouter>,
);
