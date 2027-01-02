import { expect, test, type Page } from './mockApi.ts';

const id = '12345678-0000-4000-8000-123456789012';
const archivedAt = '2026-03-01T10:00:00Z';

async function setup(page: Page, role = 'ROLE_GLOBAL_ADMIN', archived = false, alert = false, open = false) {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'user@example.test', roles: [role] } }));
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  const row = { id, detectedAt: archivedAt, detectionType: 'SMOKE', maxPriority: 'HIGH',
    type: alert ? 'ALERT' : 'INCIDENT', status: alert ? 'DISCARDED' : open ? 'OPEN' : 'RESOLVED' };
  await page.route('**/api/cases/archived*', route => route.fulfill({ json: archived ? [{ ...row, archivedAt }] : [] }));
  if (!alert) await page.route('**/api/incidents/' + id + '/report', route => {
    expect(route.request().method()).toBe('GET');
    return open ? route.fulfill({ status: 404 }) : route.fulfill({ json: {
      incidentId: id, alertId: id, aiReport: null, status: 'COMPLETED', content: 'Intervención finalizada',
      authorId: 'central', completedAt: archivedAt,
    } });
  });
  if (role === 'ROLE_GLOBAL_ADMIN') await page.route('**/api/cases/archive-candidates*',
    route => route.fulfill({ json: archived ? [] : [{ ...row, archivedAt: null }] }));
  await page.route('**/api/*/' + id + '/history', route => route.fulfill({ json: {
    alertId: id, incidentId: null, cameraId: 'removed-01', zoneId: 'hist-123', archivedAt: archived ? archivedAt : null, entries: archived
      ? [{ source: 'AUDIT', type: 'CASE_ARCHIVED', occurredAt: archivedAt, actorId: 'admin', details: {} }] : [],
  } }));
  await page.route('**/api/*/' + id + '/archive', route => {
    expect(route.request().url()).toContain('/api/' + (alert ? 'alerts' : 'incidents') + '/' + id + '/archive');
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers()['x-csrf']).toBe('test');
    archived = true;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/archivo');
}

for (const kind of ['alerts', 'incidents']) {
  test('admin archives ' + kind + ' after review and sees the audit entry', async ({ page }) => {
    await setup(page, 'ROLE_GLOBAL_ADMIN', false, kind === 'alerts');
    await page.getByText('Revisar antes de archivar').click();
    await page.getByRole('button', { name: /Archivar caso/ }).click();
    await page.getByText('Confirmar archivo').click();
    await expect(page.getByText('Caso archivado correctamente.')).toBeVisible();
    await expect(page.getByText('Operación · Caso archivado')).toBeVisible();
    await expect(page.getByText(/Ver historial/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Archivar caso|Confirmar archivo/ })).toHaveCount(0);
  });
}

test('open incident cannot be archived', async ({ page }) => {
  await setup(page, 'ROLE_GLOBAL_ADMIN', false, false, true);
  await page.getByText('Revisar antes de archivar').click();
  await expect(page.getByText(/no se puede archivar/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Archivar caso|Confirmar archivo/ })).toHaveCount(0);
});

test('a pending archive keeps the selected case visible until a conflict is reported', async ({ page }) => {
  await setup(page);
  let respond!: () => void;
  const pending = new Promise<void>(resolve => { respond = resolve; });
  const path = '**/api/incidents/' + id + '/archive';
  await page.route(path, async route => {
    await pending;
    await route.fulfill({ status: 409 });
  });
  const review = page.getByRole('button', { name: /Revisar antes de archivar/ });
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  const apply = page.getByRole('button', { name: 'Aplicar filtros' });
  const clear = page.getByRole('button', { name: 'Limpiar filtros' });
  await review.click();
  const request = page.waitForRequest(path);
  await page.getByRole('button', { name: /Archivar caso/ }).click();
  await page.getByRole('button', { name: 'Confirmar archivo' }).click();
  await request;
  try {
    await expect(apply).toBeDisabled();
    await expect(clear).toBeDisabled();
    await expect(review).toBeDisabled();
  } finally {
    respond();
  }
  await expect(page.getByRole('alert')).toContainText('descartado o resuelto');
  await expect(page.getByText(/correctamente/)).toHaveCount(0);
  await expect(apply).toBeEnabled();
  await expect(clear).toBeEnabled();
  await expect(review).toBeEnabled();
});

for (const role of ['ROLE_FIELD_OFFICER', 'ROLE_MANAGER']) {
  test(role + ' has scoped read-only history', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await setup(page, role, true);
    const filters = page.getByRole('button', { name: 'Filtros', exact: true });
    await filters.click();
    await expect(page.getByLabel('Tipo de caso')).toHaveCount(role === 'ROLE_MANAGER' ? 1 : 0);
    await filters.click();
    await page.getByText(/Ver historial/).click();
    await expect(page.getByText(/Archivado el/)).toBeVisible();
    await expect(page.getByText('Cámara histórica: removed-01')).toBeVisible();
    await expect(page.getByText('Zona histórica: hist-123')).toBeVisible();
    await expect(page.getByText('Caso archivado')).toBeVisible();
    await page.getByRole('button', { name: 'Informes' }).click();
    await expect(page.getByLabel('Documentos de la incidencia')).toContainText('Intervención finalizada');
    await page.route('**/api/incidents/' + id + '/evidence', route => route.fulfill({ json: [] }));
    await page.getByRole('button', { name: 'Evidencias' }).click();
    await expect(page.getByText('No hay evidencias registradas.')).toBeVisible();
    await page.getByRole('button', { name: /Volver al listado/ }).click();
    await expect(page.getByRole('button', { name: /Ver historial/ })).toBeFocused();
    await expect(page.getByLabel(/UUID/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Archivar caso|Confirmar archivo/ })).toHaveCount(0);
  });
}

for (const action of ['Aplicar filtros', 'Limpiar filtros']) {
  test(action + ' restores both lists after a failed archive query', async ({ page }) => {
    await setup(page);
    await expect(page.getByText('Revisar antes de archivar')).toBeVisible();
    await page.route('**/api/cases/archived*', route => route.fulfill({ status: 503 }), { times: 1 });
    await page.getByRole('button', { name: 'Filtros', exact: true }).click();
    const detection = page.getByLabel('Tipo de detección');
    await detection.fill('FIRE');
    await page.getByRole('button', { name: 'Aplicar filtros' }).click();
    await expect(page.getByRole('alert')).toContainText('No se pudo consultar el archivo');

    const apply = action === 'Aplicar filtros';
    if (apply) await detection.fill('SMOKE');
    const retry = page.waitForRequest('**/api/cases/archived*');
    await page.getByRole('button', { name: action }).click();
    expect(new URL((await retry).url()).searchParams.get('detectionType')).toBe(apply ? 'SMOKE' : null);
    await expect(page.getByRole('heading', { name: 'Casos archivados · 0' })).toBeVisible();
    await expect(page.getByText('Revisar antes de archivar')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('validates the detection interval and sends the same six filters to both lists', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  await page.getByLabel('Detección desde').fill('2026-03-01T10:00');
  await page.getByLabel('Hasta (sin incluir)').fill('2026-03-01T10:00');
  await page.getByText('Aplicar filtros').click();
  await expect(page.getByRole('alert')).toContainText('posterior');
  await page.getByLabel('Hasta (sin incluir)').fill('2026-03-01T11:00');
  await page.getByLabel('Tipo de detección').fill(' SMOKE ');
  await page.getByLabel('Estado', { exact: true }).selectOption('RESOLVED');
  await page.getByLabel('Tipo de caso').selectOption('INCIDENT');
  await page.getByLabel('Prioridad máxima').selectOption('HIGH');
  const responses = ['archived', 'archive-candidates'].map(name =>
    page.waitForResponse(response => response.url().includes('/cases/' + name + '?')));
  await page.getByText('Aplicar filtros').click();
  for (const response of await Promise.all(responses)) {
    expect(response.ok()).toBe(true);
    const params = new URL(response.url()).searchParams;
    expect(Object.fromEntries(params)).toEqual({
      type: 'INCIDENT', status: 'RESOLVED', detectionType: 'SMOKE', priority: 'HIGH',
      from: new Date('2026-03-01T10:00').toISOString(), to: new Date('2026-03-01T11:00').toISOString(),
    });
  }
});

test('archive preserves a filter when returning and supports removing it independently', async ({ page }) => {
  await setup(page, 'ROLE_MANAGER', true);
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  await page.getByLabel('Tipo de detección').fill('SMOKE');
  await page.getByLabel('Prioridad máxima').selectOption('HIGH');
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  await page.getByRole('button', { name: /Ver historial/ }).click();
  await page.getByRole('button', { name: /Volver al listado/ }).click();
  const next = page.waitForRequest('**/api/cases/archived*');
  await page.getByRole('button', { name: 'Quitar filtro: Alta' }).click();
  expect(Object.fromEntries(new URL((await next).url()).searchParams)).toEqual({ detectionType: 'SMOKE' });
  await expect(page.getByLabel('Tipo de detección')).toHaveValue('SMOKE');
});
