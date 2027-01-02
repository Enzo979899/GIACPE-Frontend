import { expect, test } from './mockApi.ts';
import type { Page } from './mockApi.ts';

async function mockSession(page: Page, role: string) {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/auth/me', (route) => route.fulfill({
    json: { email: 'account@example.test', roles: [role] },
  }));
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

test('global administrator manages plans and handles assignment conflicts', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  let archived = false;
  const plan = { id: 'north', name: 'Norte', enabled: true };
  await page.route('**/api/plans', route => route.fulfill({ json: archived ? [] : [plan] }));
  await page.route('**/api/plans?archived=true', route => route.fulfill({ json: archived ? [plan] : [] }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [] }));
  await page.route('**/api/plans/north/image', route => route.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/plans/north/deactivation', route => {
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postData()).toBeNull();
    plan.enabled = false;
    return route.fulfill({ status: 204 });
  });
  let attempts = 0;
  await page.route('**/api/plans/north', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { plan, cameras: [] } });
    expect(route.request().method()).toBe('DELETE');
    expect(route.request().headers()['x-csrf']).toBe('test');
    if (++attempts === 1) return route.fulfill({ status: 409, json: {
      detail: 'Reassign the field officers before archiving the plan',
    } });
    archived = true;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/planos');
  const archive = page.getByRole('button', { name: 'Archivar plano Norte' });
  await archive.click();
  await expect(page.getByRole('dialog')).toContainText('Desactiva el plano');
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.getByText('Desactivar plano').click();
  await archive.click();
  await page.keyboard.press('Escape');
  expect(attempts).toBe(0);
  await archive.click();
  await page.getByText('Confirmar archivo').click();
  await expect(page.getByRole('alert')).toContainText('Reasigna a los efectivos');
  await archive.click();
  await page.getByText('Confirmar archivo').click();
  await expect(page.getByText('No hay planos registrados.')).toBeVisible();
  expect(attempts).toBe(2);
});

test('admin creates a camera in a plan, changes its status and deletes it from the catalogue', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  const plan = { id: 'p', name: 'Principal', enabled: false };
  let listed = false;
  let tracking = true;
  let status = 'ACTIVE';
  await page.route('**/api/plans', r => r.fulfill({ json: [plan] }));
  await page.route('**/api/plans?archived=true', r => r.fulfill({ json: [] }));
  await page.route('**/api/plans/p', r => r.fulfill({ json: {
    plan, cameras: listed ? [{ targetId: 'c', x: .5, y: .5 }] : [],
  } }));
  await page.route('**/api/plans/p/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/plans/p/cameras', r => {
    expect(r.request().method()).toBe('POST');
    expect(r.request().postDataJSON()).toEqual({ technicalReference: 'CAM-01', status });
    listed = true;
    return r.fulfill({ status: 201, json: { targetId: 'c', x: .5, y: .5, ingestionToken: 'sensitive-test-value' } });
  });
  const camera = () => ({ id: 'c', technicalReference: 'CAM-01', status, videoReference: null });
  await page.route('**/api/cameras', r => r.fulfill({ json: listed ? [camera()] : [] }));
  await page.route('**/api/cameras?unassigned=true', r => r.fulfill({ json: [] }));
  await page.route('**/api/cameras/c/status', r => {
    if (tracking) return r.fulfill({ status: 409 });
    status = r.request().postDataJSON().status;
    return r.fulfill({ json: camera() });
  });
  await page.route('**/api/cameras/c', r => {
    expect(r.request().method()).toBe('DELETE');
    listed = false;
    return r.fulfill({ status: 204 });
  });
  await page.goto('/planos');
  await page.getByRole('button', { name: /Principal.*Sin publicar/ }).click();
  await page.getByRole('button', { name: 'Editar posiciones' }).click();
  await page.getByText('Nueva cámara').click();
  await expect(page.getByText('Crear cámara')).toBeDisabled();
  await page.getByLabel('Referencia técnica').fill('CAM-01');
  await expect(page.getByLabel('Zona')).toHaveCount(0);
  await page.getByRole('button', { name: 'Crear cámara' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Cámaras sin asignar' })).toBeDisabled();
  await expect(page.getByText('Cámara CAM-01 · En este plano')).toBeVisible();
  await expect(page.getByLabel('X horizontal')).toHaveValue('50');
  await expect(page.getByLabel('Y vertical')).toHaveValue('50');
  await expect(page.getByLabel('Posición de Cámara CAM-01')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('sensitive-test-value');
  await page.route('**/api/plans/p/cameras/c', route => {
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postDataJSON()).toEqual({ x: 0.25, y: 0.5 });
    return route.fulfill({ json: { targetId: 'c', x: 0.25, y: 0.5 } });
  });
  await page.getByLabel('X horizontal').fill('25');
  await page.getByText('Guardar posición').click();
  await expect(page.getByText(/Posición guardada/)).toBeVisible();
  const deactivate = page.getByRole('button', { name: 'Desactivar cámara CAM-01' });
  await deactivate.click();
  await expect(page.getByText(/seguimiento de detección activo/)).toBeVisible();
  tracking = false;
  await deactivate.click();
  await page.getByRole('button', { name: 'Activar cámara CAM-01', exact: true }).click();
  await expect(deactivate).toBeVisible();
  await deactivate.click();
  await expect(page.getByText('Cámara desactivada.')).toBeVisible();
  await page.getByRole('link', { name: 'Cámaras', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Crear cámara' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Eliminar cámara CAM-01' }).click();
  await expect(page.getByRole('dialog')).toContainText('no se puede deshacer');
  expect(listed).toBe(true);
  await page.getByText('Confirmar eliminación').click();
  await expect(page.getByText('No hay cámaras registradas.')).toBeVisible();
});

test('manager can view plans and cameras without editing controls', async ({ page }) => {
  await mockSession(page, 'ROLE_MANAGER');
  await page.route('**/api/plans', route => route.fulfill({ json: [{ id: 'north', name: 'Norte', enabled: false }] }));
  await page.route('**/api/plans?archived=true', route => route.fulfill({ json: [] }));
  await page.route('**/api/plans/north', route => route.fulfill({ json: {
    plan: { id: 'north', name: 'Norte', enabled: false }, cameras: [],
  } }));
  await page.route('**/api/plans/north/image', route => route.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/cameras', (route) => route.fulfill({
    json: [{ id: 'camera-1', technicalReference: 'CAM-01', status: 'ACTIVE' }],
  }));

  await page.goto('/planos');
  await expect(page.getByRole('heading', { name: 'Norte' })).toBeVisible();
  await expect(page.getByRole('button', { name: /activar plano|archivar plano|cargar plano/i })).toHaveCount(0);
  await page.getByRole('link', { name: 'Cámaras', exact: true }).click();
  await expect(page.getByText('CAM-01', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /editar cámara|crear cámara|configurar vídeo|activar cámara|eliminar cámara/i })).toHaveCount(0);
});

test('admin changes an unpositioned camera status from the global catalogue and keeps state after a failed write', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  let status = 'ACTIVE';
  let failNext = true;
  const camera = () => ({ id: 'unpositioned', technicalReference: 'CAM-GLOBAL', status, videoReference: null });
  await page.route('**/api/cameras', route => route.fulfill({ json: [camera()] }));
  await page.route('**/api/cameras/unpositioned/status', route => {
    expect(route.request().method()).toBe('PUT');
    if (failNext) {
      failNext = false;
      return route.fulfill({ status: 409, json: { detail: 'La cámara tiene un seguimiento activo' } });
    }
    status = route.request().postDataJSON().status;
    return route.fulfill({ json: camera() });
  });

  await page.goto('/camaras');
  const toggle = () => page.getByRole('button', { name: /activar|desactivar/ }).filter({ hasText: /Activar|Desactivar/ });
  await expect(page.getByText('Activa', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Desactivar cámara CAM-GLOBAL' }).click();
  await expect(page.getByRole('alert')).toContainText('seguimiento de detección activo');
  await expect(page.getByText('Activa', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Desactivar cámara CAM-GLOBAL' }).click();
  await expect(page.getByText('Cámara desactivada.')).toBeVisible();
  await expect(page.getByText('Inactiva', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Activar cámara CAM-GLOBAL' }).click();
  await expect(page.getByText('Cámara activada.')).toBeVisible();
  await expect(page.getByText('Activa', { exact: true })).toBeVisible();
  await expect(toggle()).toHaveCount(1);
});

test('field officer cannot access facility navigation or routes', async ({ page }) => {
  await mockSession(page, 'ROLE_FIELD_OFFICER');
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [] }));
  const facilityRequests: string[] = [];
  await page.route(/\/api\/(plans|cameras)/, (route) => {
    facilityRequests.push(route.request().url());
    return route.fulfill({ status: 403 });
  });

  for (const path of ['/planos', '/camaras']) {
    await page.goto(path);
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: /Cámaras|Planos/ })).toHaveCount(0);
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
  await page.getByRole('button', { name: /Retirar vídeo/ }).click();
  await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
  await expect(page.getByText('Vídeo: Sin asociar')).toBeVisible();
  expect(writes).toEqual(['norte.mp4', 'norte.mp4', 'sur.mp4', null].map(videoReference => ({ videoReference })));
});
