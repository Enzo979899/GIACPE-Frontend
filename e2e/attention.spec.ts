import { test, expect, type Page } from '@playwright/test';

const location = { cameraId: 'c', zoneId: 'z', detectedAt: '2026-01-10T12:00:00Z' };
const alert = { ...location, id: 'alert001', type: 'ALERT', status: 'PENDING', maxPriority: 'HIGH' };
const incident = { ...location, id: 'case0001', type: 'INCIDENT', status: 'OPEN', maxPriority: 'LOW' };
const list = '**/api/dashboard/active-attention';
const summary = '**/api/dashboard/summary';
const markers = '**/api/map/markers';

async function session(page: Page, role: string) {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'user@example.test', roles: [role] } }));
}

test.beforeEach(async ({ page }) => {
  await session(page, 'ROLE_MANAGER');
  await page.route(list, route => route.fulfill({ json: [alert, incident] }));
  await page.route(summary, route => route.fulfill({ json: {
    pendingAlerts: 1, activeIncidents: 1, pendingHumanReports: 1,
    pendingReports: [{ ...location, incidentId: incident.id, alertId: alert.id }],
  } }));
  await page.route(markers, route => route.fulfill({ json: [
    { cameraId: 'c', total: 2, maxPriority: 'HIGH', members: [alert, incident] },
  ] }));
  await page.route('**/api/zones', route => route.fulfill({ json: [{ id: 'z', name: 'Sala', status: 'ACTIVE' }] }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [{ id: 'c', technicalReference: 'CAM01', zoneId: 'z' }] }));
  await page.route('**/api/floors', route => route.fulfill({ json: [] }));
});

test('filters preserve global counts and reports open without a floor plan', async ({ page }) => {
  await session(page, 'ROLE_GLOBAL_ADMIN');
  await page.goto('/');
  const panel = page.locator('#attention');
  await expect(panel.getByRole('listitem').first()).toContainText('alert001');
  await page.getByRole('button', { name: /Prioridad alta/ }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(1);
  await panel.getByLabel('Tipo').selectOption('INCIDENT');
  await expect(panel.getByText(/Sin resultados/)).toBeVisible();
  await expect(panel.getByLabel('Estado').getByText('Pendiente')).toHaveCount(0);
  await panel.getByText('Limpiar filtros').click();
  await panel.getByLabel('Desde').fill('2026-01-11T00:00');
  await panel.getByLabel('Hasta').fill('2026-01-10T00:00');
  await expect(panel.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: /Informes pendientes/ }).click();
  await panel.getByRole('button', { name: /Informe ·/ }).click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('Alerta: alert001');
  await expect(page.getByText('Sin planos publicados.')).toBeVisible();
});

test('officer uses only the scoped list on a narrow screen', async ({ page }) => {
  await session(page, 'ROLE_FIELD_OFFICER');
  await page.route(list, route => route.fulfill({ json: [incident] }));
  const restricted: string[] = [];
  page.on('request', r => {
    if (/api\/(dashboard\/summary|map|zones|cameras|floors)/.test(r.url())) restricted.push(r.url());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: /case0001/ }).click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('Abierta');
  expect(await page.locator('html').evaluate(e => e.scrollWidth)).toBe(320);
  expect(restricted).toEqual([]);
});

test('locates the selected camera, shows totals and retains the image on refresh', async ({ page }) => {
  const image = await page.screenshot();
  let images = 0;
  await page.route('**/api/floors', route => route.fulfill({ json: ['1','2'].map(id =>
    ({ id, planId: id, enabled: true, name: 'Planta ' + id })) }));
  await page.route('**/api/floor-plans/*', route => {
    const id = route.request().url().slice(-1);
    return route.fulfill({ json: {
      plan: { id, floorId: id, enabled: true, name: 'Plano ' + id }, zones: [],
      cameras: id === '2' ? [{ targetId: 'c', x: 0.5, y: 0.5 }] : [],
    } });
  });
  await page.route('**/api/floor-plans/*/image', route => {
    images++;
    return route.fulfill({ body: image, contentType: 'image/png' });
  });
  await page.goto('/');
  await expect(page.getByAltText('Plano 1')).toBeVisible();
  await page.getByRole('button', { name: /Alertas pendientes/ }).click();
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).press('Enter');
  const marker = page.getByRole('button', { name: /Cámara CAM01 · 1 de 2/ });
  await expect(marker).toHaveAttribute('aria-pressed', 'true');
  await marker.click();
  await expect(page.getByText('Actividad de la cámara (2)')).toBeVisible();
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  expect(images).toBe(2);

  const panel = page.locator('#attention');
  await panel.getByText('Limpiar filtros').click();
  await panel.getByRole('button', { name: /alert001/ }).click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('alert001');
  await page.getByLabel('Planta', { exact: true }).selectOption('1');
  await expect(page.getByAltText('Plano 1')).toBeVisible();
  await panel.getByRole('button', { name: /case0001/ }).click();
  await expect(page.getByAltText('Plano 2')).toBeVisible();
  await expect(page.getByLabel('Detalle operativo')).toContainText('case0001');
});

test('partial failures retain stale data until recovery and clear resolved details', async ({ page }) => {
  await page.route(summary, r => r.fulfill({ status: 403 }));
  await page.route(markers, r => r.fulfill({ status: 500 }));
  await page.goto('/');
  await expect(page.getByText('Resumen: Acceso denegado.')).toBeVisible();
  await expect(page.getByText(/Marcadores: No se pudo/)).toBeVisible();
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).click();
  await page.route(list, r => r.fulfill({ status: 500 }));
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Atención activa: Datos desactualizados.')).toBeVisible();
  await expect(page.getByLabel('Detalle operativo')).toContainText('alert001');
  await page.route(list, r => r.fulfill({ json: [] }));
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Sin actividad pendiente.')).toBeVisible();
  await expect(page.getByLabel('Detalle operativo')).toHaveCount(0);
});

test('automatic refresh keeps filters and expires the session on 401', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: /Alertas pendientes/ }).click();
  await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  await page.route(list, r => r.fulfill({ json: [incident] }));
  await page.clock.fastForward(16000);
  await expect(page.getByText(/Sin resultados/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  await page.route(list, r => r.fulfill({ status: 401 }));
  await page.clock.fastForward(16000);
  await expect(page.getByText(/La sesión ha caducado/)).toBeVisible();
});
