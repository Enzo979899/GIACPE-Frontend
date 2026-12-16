import { expect, test } from './mockApi.ts';
import type { Page } from './mockApi.ts';

async function mockSession(page: Page, role: string) {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/auth/me', (route) => route.fulfill({
    json: { email: 'account@example.test', roles: [role] },
  }));
}

test('global administrator manages floors and handles assignment conflicts', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  let archived = false;
  const floor = { id: 'north', name: 'Norte', enabled: false, planId: null };
  await page.route('**/api/floor-plans', route => route.fulfill({ json: [] }));
  await page.route('**/api/floors', route => route.fulfill({ json: archived ? [] : [floor] }));
  let attempts = 0;
  await page.route('**/api/floors/north', route => {
    expect(route.request().method()).toBe('DELETE');
    expect(route.request().headers()['x-csrf']).toBe('test');
    if (++attempts === 1) return route.fulfill({ status: 409 });
    archived = true;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/plantas');
  const archive = page.getByRole('button', { name: 'Archivar planta Norte' });
  await archive.click();
  await page.getByRole('dialog').getByText('Cancelar').click();
  expect(attempts).toBe(0);
  await archive.click();
  await page.getByText('Confirmar archivo').click();
  await expect(page.getByRole('alert')).toContainText('Reasigna a los efectivos');
  await archive.click();
  await page.getByText('Confirmar archivo').click();
  await expect(page.getByText('No hay plantas registradas.')).toBeVisible();
  expect(attempts).toBe(2);
});

test('admin creates, edits, deactivates, reactivates and archives a camera', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  let camera = { id: 'c', technicalReference: 'CAM-01', status: 'ACTIVE' };
  let listed = false;
  let tracking = true;
  await page.route('**/api/cameras**', route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'GET') return route.fulfill({ json: listed ? [camera] : [] });
    expect(req.headers()['x-csrf']).toBe('test');
    if (req.method() === 'DELETE') {
      expect(path).toBe('/api/cameras/c');
      listed = false;
      return route.fulfill({ status: 204 });
    }
    const data = req.postDataJSON();
    if (path.endsWith('/status')) {
      expect(req.method()).toBe('PUT');
      expect(data).toEqual({ status: camera.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
      if (tracking) return route.fulfill({ status: 409 });
    } else {
      expect(req.method()).toBe(listed ? 'PUT' : 'POST');
      expect(data).toEqual({ technicalReference: listed ? 'CAM-02' : 'CAM-01', status: 'ACTIVE' });
    }
    camera = { ...camera, ...data };
    listed = true;
    return route.fulfill({ json: camera });
  });
  await page.goto('/camaras');
  await page.getByLabel('Referencia técnica').fill('CAM-01');
<<<<<<< HEAD
  await expect(page.getByLabel('Zona')).toHaveCount(0);
=======
>>>>>>> 08e0281fdc3ef3766e5f3915684e5afd5153436a
  await page.getByText('Crear cámara').click();
  await page.getByRole('button', { name: 'Editar cámara CAM-01' }).click();
  await page.getByLabel('Referencia técnica').fill('CAM-02');
  await page.getByText('Guardar cambios').click();
  const deactivate = page.getByRole('button', { name: 'Desactivar cámara CAM-02' });
  await deactivate.click();
  await expect(page.getByRole('alert')).toContainText('seguimiento de detección activo');
  tracking = false;
  await deactivate.click();
  await page.getByRole('button', { name: 'Activar cámara CAM-02', exact: true }).click();
  await expect(deactivate).toBeVisible();
  await page.getByRole('button', { name: 'Archivar cámara CAM-02' }).click();
  await page.getByText('Confirmar archivo').click();
  await expect(page.getByText('No hay cámaras registradas.')).toBeVisible();
});

test('manager can view floors and cameras without editing controls', async ({ page }) => {
  await mockSession(page, 'ROLE_MANAGER');
  await page.route('**/api/floors', route => route.fulfill({ json: [{ id: 'north', name: 'Norte', enabled: false }] }));
  await page.route('**/api/floor-plans', route => route.fulfill({ json: [] }));
  await page.route('**/api/cameras', (route) => route.fulfill({
    json: [{ id: 'camera-1', technicalReference: 'CAM-01', status: 'ACTIVE' }],
  }));

  await page.goto('/plantas');
  await expect(page.getByText('Norte', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /archivar planta|guardar planta/i })).toHaveCount(0);
  await page.getByRole('link', { name: 'Cámaras' }).click();
  await expect(page.getByText('CAM-01', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /editar cámara|crear cámara|configurar vídeo|activar cámara|archivar cámara/i })).toHaveCount(0);
});

test('field officer cannot access facility navigation or routes', async ({ page }) => {
  await mockSession(page, 'ROLE_FIELD_OFFICER');
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [] }));
  const facilityRequests: string[] = [];
  await page.route(/\/api\/(floors|floor-plans|cameras)/, (route) => {
    facilityRequests.push(route.request().url());
    return route.fulfill({ status: 403 });
  });

  for (const path of ['/plantas', '/camaras']) {
    await page.goto(path);
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: /Plantas|Cámaras|Planos/ })).toHaveCount(0);
  }
  expect(facilityRequests).toEqual([]);
});

test('admin associates, replaces and removes a prerecorded video after a denied write', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  const camera = { id: 'one', technicalReference: 'CAM-01', status: 'ACTIVE', videoReference: null };
  await page.route('**/api/cameras', route => route.fulfill({ json: [camera] }));
  const writes: unknown[] = [];
  await page.route('**/api/cameras/one/video-source', route => {
    const request = route.request();
    expect(request.method()).toBe('PUT');
    expect(request.headers()['x-csrf']).toBe('test');
    writes.push(request.postDataJSON());
    if (writes.length === 1) return route.fulfill({ status: 403 });
    return route.fulfill({ json: { ...camera, ...request.postDataJSON() } });
  });
  await page.goto('/camaras');
  const configure = page.getByRole('button', { name: 'Configurar vídeo de CAM-01' });
  const input = page.getByLabel('Referencia del vídeo');
  const save = page.getByRole('button', { name: 'Guardar vídeo' });
  await configure.click();
  await input.fill('   ');
  await expect(save).toBeDisabled();
  await input.fill(' norte.mp4 ');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('No tienes permiso');
  await save.click();
  await expect(page.getByText('Vídeo: norte.mp4')).toBeVisible();
  await configure.click();
  await expect(input).toHaveValue('norte.mp4');
  await input.fill('sur.mp4');
  await save.click();
  await expect(page.getByText('Vídeo: sur.mp4')).toBeVisible();
  await configure.click();
  await page.getByRole('button', { name: 'Retirar vídeo' }).click();
  await expect(page.getByText('Vídeo: Sin asociar')).toBeVisible();
  expect(writes).toEqual(['norte.mp4', 'norte.mp4', 'sur.mp4', null].map(videoReference => ({ videoReference })));
});
