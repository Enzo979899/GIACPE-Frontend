import { test, expect } from '@playwright/test';

const inbox = '**/api/notifications';
const notice = { id: 'one', description: 'Intervención asignada', occurredAt: '2026-01-11T00:00:00Z' };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ json: {
    email: 'officer@example.test', roles: ['ROLE_FIELD_OFFICER'],
  } }));
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [] }));
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
});

test('mobile inbox only records an explicit reading and persists it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  let read = false;
  await page.route(inbox, route => route.fulfill({ json: [{ ...notice, readStatus: read ? 'READ' : 'PENDING' }] }));
  await page.route(inbox + '/one/read', route => {
    read = route.request().method() === 'PUT' && route.request().headers()['x-csrf'] === 'test';
    return route.fulfill({ status: read ? 204 : 403 });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Notificaciones 1/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Pendiente')).toBeVisible();
  expect(read).toBe(false);
  await dialog.getByText('Marcar como leída').click();
  await expect(dialog.getByText('Leída', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Notificaciones 0/ })).toBeVisible();
});

test('refreshes an open inbox and removes stale data on denial', async ({ page }) => {
  await page.clock.install();
  let phase = 0;
  await page.route(inbox, route => phase === 2 ? route.fulfill({ status: 403 })
    : route.fulfill({ json: phase ? [{ ...notice, readStatus: 'PENDING' }] : [] }));
  await page.goto('/');
  await page.getByRole('button', { name: /Notificaciones 0/ }).click();
  await expect(page.getByText('No tienes notificaciones.')).toBeVisible();
  phase++;
  await page.clock.fastForward(16000);
  await expect(page.getByText(notice.description)).toBeVisible();
  phase++;
  await page.clock.fastForward(16000);
  await expect(page.getByRole('dialog')).toContainText('Acceso denegado');
  await expect(page.getByText(notice.description)).toHaveCount(0);
});

test('failed reading keeps the notice pending', async ({ page }) => {
  await page.route(inbox, route => route.fulfill({ json: [{ ...notice, readStatus: 'PENDING' }] }));
  await page.route(inbox + '/one/read', route => route.fulfill({ status: 500 }));
  await page.goto('/');
  await page.getByRole('button', { name: /Notificaciones 1/ }).click();
  await page.getByText('Marcar como leída').click();
  await expect(page.getByRole('dialog')).toContainText('No se pudo registrar');
  await expect(page.getByRole('dialog').getByText('Pendiente')).toBeVisible();
});

test('expired inbox session returns to login', async ({ page }) => {
  await page.route(inbox, route => route.fulfill({ status: 401 }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
});
