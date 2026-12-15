import { expect, test } from './mockApi.ts';
import type { Page } from './mockApi.ts';

const activeZone = { id: 'north', name: 'Norte', status: 'ACTIVE' };
const inactiveZone = { id: 'south', name: 'Sur', status: 'INACTIVE' };

async function mockSession(page: Page, role: string) {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/auth/me', (route) => route.fulfill({
    json: { email: 'account@example.test', roles: [role] },
  }));
}

test('global administrator manages zones and cameras with CSRF protection', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', (route) => route.fulfill({
    json: { headerName: 'X-CSRF-TOKEN', token: 'test-token' },
  }));
  let zone = activeZone;
  let tracking = true;
  let camera = { id: 'camera-1', technicalReference: 'CAM-01', status: 'ACTIVE', zoneId: zone.id };
  await page.route('**/api/zones**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: [zone, inactiveZone] });
    expect(request.headers()['x-csrf-token']).toBe('test-token');
    if (request.url().endsWith('/deactivation')) {
      if (camera.status === 'ACTIVE') return route.fulfill({ status: 409 });
      zone = { ...zone, status: 'INACTIVE' };
      return route.fulfill({ status: 204 });
    }
    expect(request.method()).toBe('PUT');
    expect(request.postDataJSON()).toEqual({ name: 'Tribuna norte' });
    zone = { ...zone, name: 'Tribuna norte' };
    return route.fulfill({ json: zone });
  });
  await page.route('**/api/cameras**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: [camera] });
    expect(request.method()).toBe('PUT');
    expect(request.headers()['x-csrf-token']).toBe('test-token');
    expect(request.postDataJSON()).toEqual({ technicalReference: 'CAM-01', status: 'INACTIVE', zoneId: 'north' });
    if (tracking) return route.fulfill({ status: 409 });
    camera = { ...camera, status: 'INACTIVE' };
    return route.fulfill({ json: camera });
  });

  await page.goto('/zonas');
  await page.getByRole('button', { name: 'Editar zona Norte' }).click();
  await page.getByLabel('Nombre').fill('Tribuna norte');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByRole('button', { name: 'Desactivar zona Tribuna norte' }).click();
  await expect(page.getByRole('alert')).toContainText('Desactiva o reasigna las cámaras activas');

  await page.getByRole('link', { name: 'Cámaras' }).click();
  await expect(page.getByRole('button', { name: 'Crear cámara' })).toBeDisabled();
  await expect(page.getByLabel('Zona').locator('option', { hasText: 'Sur' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar cámara CAM-01' }).click();
  await page.getByLabel('Estado').selectOption('INACTIVE');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('alert')).toContainText('seguimiento de detección activo');
  tracking = false;
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cámara actualizada.')).toBeVisible();

  await page.getByRole('link', { name: 'Zonas' }).click();
  await page.getByRole('button', { name: 'Desactivar zona Tribuna norte' }).click();
  await expect(page.getByText('Zona desactivada.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Desactivar zona Tribuna norte' })).toHaveCount(0);
});

test('manager can view zones and cameras without editing controls', async ({ page }) => {
  await mockSession(page, 'ROLE_MANAGER');
  await page.route('**/api/zones', (route) => route.fulfill({ json: [activeZone] }));
  await page.route('**/api/cameras', (route) => route.fulfill({
    json: [{ id: 'camera-1', technicalReference: 'CAM-01', status: 'ACTIVE', zoneId: 'north' }],
  }));

  await page.goto('/zonas');
  await expect(page.getByText('Norte', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /editar zona|crear zona|desactivar zona/i })).toHaveCount(0);
  await page.getByRole('link', { name: 'Cámaras' }).click();
  await expect(page.getByText('CAM-01', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /editar cámara|crear cámara|configurar vídeo/i })).toHaveCount(0);
});

test('field officer cannot access facility navigation or routes', async ({ page }) => {
  await mockSession(page, 'ROLE_FIELD_OFFICER');
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [] }));
  const facilityRequests: string[] = [];
  await page.route(/\/api\/(zones|cameras)/, (route) => {
    facilityRequests.push(route.request().url());
    return route.fulfill({ status: 403 });
  });

  for (const path of ['/zonas', '/camaras']) {
    await page.goto(path);
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('navigation', { name: 'Recinto' })).toHaveCount(0);
  }
  expect(facilityRequests).toEqual([]);
});

test('admin associates, replaces and removes a prerecorded video after a denied write', async ({ page }) => {
  await mockSession(page, 'ROLE_GLOBAL_ADMIN');
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.route('**/api/zones', route => route.fulfill({ json: [activeZone] }));
  const camera = { id: 'one', technicalReference: 'CAM-01', status: 'ACTIVE', zoneId: 'north', videoReference: null };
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
