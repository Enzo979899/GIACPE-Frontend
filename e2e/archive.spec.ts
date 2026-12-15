import { expect, test, type Page } from '@playwright/test';

const id = '12345678-0000-4000-8000-123456789012';
const archivedAt = '2026-03-01T10:00:00Z';

async function setup(page: Page, role = 'ROLE_GLOBAL_ADMIN', archived = false) {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'user@example.test', roles: [role] } }));
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.route('**/api/*?archived=true', route => route.fulfill({ json: archived ? [{ id }] : [] }));
  await page.route('**/api/*/' + id + '/history', route => route.fulfill({ json: {
    alertId: id, incidentId: null, archivedAt: archived ? archivedAt : null, entries: archived
      ? [{ source: 'AUDIT', type: 'CASE_ARCHIVED', occurredAt: archivedAt, actorId: 'admin', details: {} }] : [],
  } }));
  await page.route('**/api/*/' + id + '/archive', route => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers()['x-csrf']).toBe('test');
    archived = true;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/archivo');
}

for (const kind of ['alerts', 'incidents']) {
  test('admin archives ' + kind + ' after review and sees the audit entry', async ({ page }) => {
    await setup(page);
    const alert = kind === 'alerts';
    if (alert) await page.getByRole('button', { name: 'Alertas' }).click();
    await page.route('**/api/' + kind + '/' + id, route => route.fulfill({
      json: alert ? { alert: { status: 'DISCARDED' } } : { status: 'RESOLVED' },
    }));
    await page.getByLabel(/UUID/).fill(id);
    await page.getByText('Revisar antes de archivar').click();
    await page.getByText('Confirmar archivo').click();
    await expect(page.getByText('Caso archivado correctamente.')).toBeVisible();
    await expect(page.getByText('Operación · Caso archivado')).toBeVisible();
    await expect(page.getByText(/Ver historial/)).toBeVisible();
    await expect(page.getByText('Confirmar archivo')).toHaveCount(0);
  });
}

test('open incident cannot be archived', async ({ page }) => {
  await setup(page);
  await page.route('**/api/incidents/' + id, route => route.fulfill({ json: { status: 'OPEN' } }));
  await page.getByLabel(/UUID/).fill(id);
  await page.getByText('Revisar antes de archivar').click();
  await expect(page.getByText(/no se puede archivar/)).toBeVisible();
  await expect(page.getByText('Confirmar archivo')).toHaveCount(0);
});

test('conflict keeps the case visible without reporting success', async ({ page }) => {
  await setup(page);
  await page.route('**/api/incidents/' + id, route => route.fulfill({ json: { status: 'RESOLVED' } }));
  await page.route('**/api/incidents/' + id + '/archive', route => route.fulfill({ status: 409 }));
  await page.getByLabel(/UUID/).fill(id);
  await page.getByText('Revisar antes de archivar').click();
  await page.getByText('Confirmar archivo').click();
  await expect(page.getByRole('alert')).toContainText('descartado o resuelto');
  await expect(page.getByText(/correctamente/)).toHaveCount(0);
});

for (const role of ['ROLE_FIELD_OFFICER', 'ROLE_MANAGER']) {
  test(role + ' has scoped read-only history', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await setup(page, role, true);
    await expect(page.getByRole('button', { name: 'Alertas' })).toHaveCount(role === 'ROLE_MANAGER' ? 1 : 0);
    await page.getByText(/Ver historial/).click();
    await expect(page.getByText(/Archivado el/)).toBeVisible();
    await expect(page.getByLabel(/UUID/)).toHaveCount(0);
    await expect(page.getByText('Confirmar archivo')).toHaveCount(0);
  });
}
