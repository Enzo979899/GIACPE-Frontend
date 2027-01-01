import { test, expect } from './mockApi.ts';

for (const role of ['ROLE_GLOBAL_ADMIN', 'ROLE_MANAGER', 'ROLE_FIELD_OFFICER']) {
  test(role + ' fits the mobile viewport and opens authorized navigation', async ({ page }) => {
    await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'mobile@example.test', roles: [role] } }));
    for (const path of ['notifications', 'dashboard/active-attention', 'map/markers', 'cameras', 'plans?activeOnly=true']) {
      await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
    }
    await page.route('**/api/dashboard/summary', route => route.fulfill({
      json: { pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
    }));
    await page.route('**/api/cases/**', route => route.fulfill({ json: [] }));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: role === 'ROLE_FIELD_OFFICER' ? 'Mis incidencias' : 'Resumen operativo' })).toBeVisible();
    const menu = page.getByRole('button', { name: 'Secciones y sesión' });
    if (await menu.isVisible()) {
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await menu.click();
      await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
      await page.mouse.click(4, 600);
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await menu.click();
      await menu.press('Escape');
      await expect(menu).toBeFocused();
      await menu.click();
    }
    await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(role === 'ROLE_GLOBAL_ADMIN' ? 1 : 0);
    await expect(page.getByRole('link', { name: 'Archivo' })).toBeVisible();
    await page.getByRole('link', { name: 'Archivo' }).click();
    await expect(page.getByRole('heading', { name: 'Archivo de casos' })).toBeVisible();
    await expect(page.getByText('Casos archivados · 0')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator('header').first()).not.toContainText(role);
    if (await menu.isVisible()) await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('link', { name: 'GIACPE' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByText('Sin actividad pendiente.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerWidth),
    );
  });
}

test('central switches between activity, map and reports without stacking views or losing filters', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const entry = {
    id: 'alert001', type: 'ALERT', status: 'PENDING', maxPriority: 'HIGH',
    cameraId: 'one', detectedAt: '2026-01-10T12:00:00Z', aiReport: 'Detección en el acceso',
  };
  await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'central@example.test', roles: ['ROLE_MANAGER'] } }));
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [entry] }));
  await page.route('**/api/dashboard/summary', route => route.fulfill({
    json: { pendingAlerts: 1, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
  }));
  for (const path of ['notifications', 'map/markers', 'cameras', 'plans?activeOnly=true']) {
    await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
  }
  await page.goto('/');
  const list = page.locator('#attention');
  const plan = page.getByRole('region', { name: 'Plano del recinto' });
  await expect(plan).toBeHidden();
  await page.getByRole('button', { name: /Prioridad alta/ }).click();
  const alert = list.getByRole('button', { name: /alert001/ });
  await alert.click();
  await expect(list).toBeHidden();
  await expect(page.getByText('Detección en el acceso')).toBeHidden();
  await page.getByText('Informe automático de IA').click();
  await expect(page.getByText('Detección en el acceso')).toBeVisible();
  await page.getByText('Volver al listado').click();
  await expect(alert).toBeFocused();
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await expect(plan).toBeVisible();
  await expect(list).toBeHidden();
  await page.getByRole('button', { name: /Informes pendientes/ }).click();
  await expect(plan).toBeHidden();
  await expect(page.getByText('Sin informes pendientes.')).toBeVisible();
  await page.getByRole('button', { name: 'Actividad', exact: true }).click();
  await expect(list.getByRole('button', { name: 'Quitar filtro: Alta' })).toBeVisible();
  await list.getByRole('button', { name: 'Filtros' }).click();
  await expect(list.getByLabel('Prioridad')).toHaveValue('HIGH');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('plan filters, namesakes, a failed assignment and the last unassigned officer on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'central@example.test', roles: ['ROLE_MANAGER'] } }));
  await page.route('**/api/notifications', r => r.fulfill({ json: [] }));
  await page.route('**/api/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.route('**/api/users/field-officers', r => r.fulfill({ json: [
    { id: 'one', name: 'Ana Ruiz', planId: 'a' }, { id: 'two', name: 'Ana Ruiz', planId: null },
  ] }));
  await page.route('**/api/plans', r => r.fulfill({ json: [
    { id: 'a', name: 'Norte', enabled: true }, { id: 'b', name: 'Sur', enabled: false },
  ] }));
  let attempts = 0;
  await page.route('**/api/users/two/plan', r => {
    expect(r.request().postDataJSON()).toEqual({ planId: 'b' });
    return r.fulfill({ status: ++attempts === 1 ? 409 : 204 });
  });
  await page.goto('/asignaciones?plano=a');
  await expect(page.getByRole('button', { name: /Ana Ruiz.*one/ })).toBeVisible();
  await page.getByRole('button', { name: 'Sin plano 1' }).click();
  await page.getByRole('button', { name: /Ana Ruiz.*two/ }).click();
  await expect(page.getByLabel('Buscar efectivo')).toBeHidden();
  await page.getByLabel('Nuevo plano').selectOption('b');
  const submit = page.getByRole('button', { name: 'Asignar plano' });
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('efectivos activos');
  await expect(page.getByRole('button', { name: 'Sin plano 1' })).toBeVisible();
  await submit.click();
  await expect(page.getByRole('button', { name: 'Sin plano 0' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ana Ruiz.*two.*Sur/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('fixed navigation and filters remain visible while scrolling a long directory', async ({ page }) => {
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] } }));
  await page.route('**/api/notifications', r => r.fulfill({ json: [] }));
  await page.route('**/api/cameras', r => r.fulfill({ json: Array.from({ length: 60 }, (_, i) =>
    ({ id: String(i), technicalReference: 'Cámara ' + i, status: 'ACTIVE' })) }));
  await page.goto('/planos/camaras');
  const controls = [page.getByAltText('GIACPE'), page.getByRole('button', { name: /Notificaciones/ }),
    page.getByRole('navigation', { name: 'Gestión de planos' }), page.getByRole('group', { name: 'Estado de cámaras' }),
    page.getByLabel('Buscar cámara')];
  const positions = () => Promise.all(controls.map(async control => (await control.boundingBox())?.y));
  await expect(controls[4]).toBeVisible();
  const before = await positions();
  const last = page.getByRole('button', { name: /Cámara 59/ });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await positions()).toEqual(before);
  for (const control of controls) await expect(control).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('plan filters scroll horizontally without moving the officer directory', async ({ page }) => {
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] } }));
  await page.route('**/api/notifications', r => r.fulfill({ json: [] }));
  await page.route('**/api/users/field-officers', r => r.fulfill({ json: [{ id: 'one', name: 'Ana', planId: '39' }] }));
  await page.route('**/api/plans', r => r.fulfill({ json: Array.from({ length: 40 }, (_, i) =>
    ({ id: String(i), name: 'Acceso ' + i, enabled: i % 2 === 0 })) }));
  await page.goto('/asignaciones');
  const bar = page.getByRole('group', { name: 'Filtrar efectivos' });
  await bar.getByRole('button', { name: 'Acceso 39 1' }).click();
  await expect(page.getByRole('button', { name: /Ana.*Acceso 39/ })).toBeVisible();
  expect(await bar.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
});
