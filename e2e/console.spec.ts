import { expect, test } from './mockApi.ts';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [] }));
  await page.route('**/api/dashboard/summary', route => route.fulfill({ json: {
    pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [],
  } }));
  await page.route('**/api/map/markers', route => route.fulfill({ json: [] }));
  await page.route('**/api/floors', route => route.fulfill({ json: [] }));
});

test('login fits a narrow screen and supports keyboard submission', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401 }));
  await page.route('**/api/auth/csrf', route => route.fulfill({
    json: { headerName: 'X-CSRF-TOKEN', token: 'test-token' },
  }));
  await page.route('**/api/auth/login', route => route.fulfill({ status: 401 }));
  await page.goto('/');
  const logo = page.getByRole('img', { name: 'GIACPE' });
  await expect.poll(() => logo.evaluate(image => Reflect.get(image, 'naturalWidth'))).toBeGreaterThan(0);
  await page.keyboard.press('Tab');
  const email = page.getByLabel('Correo electrónico');
  await expect(email).toBeFocused();
  await expect(email).toHaveCSS('outline-style', 'solid');
  await email.fill('test@example.test');
  const password = page.getByLabel('Contraseña');
  await password.fill('invalid');
  await password.press('Enter');
  await expect(page.getByRole('status')).toContainText('Credenciales incorrectas');
  await expect(password).toHaveValue('');
  expect(await page.locator('html').evaluate(root => root.scrollWidth)).toBe(320);
});

test('navigation marks only the current screen', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] },
  }));
  await page.route('**/api/zones**', route => route.fulfill({ json: [] }));
  await page.route('**/api/cameras**', route => route.fulfill({ json: [] }));
  await page.goto('/zonas');
  const current = page.getByRole('navigation', { name: 'Principal' }).locator('[aria-current="page"]');
  await expect(current).toHaveText('Zonas');
  await page.getByRole('link', { name: 'Cámaras' }).click();
  await expect(current).toHaveText('Cámaras');
});

test('console shows the selected zone and its cameras alongside the plan', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] },
  }));
  await page.route('**/api/zones', route => route.fulfill({ json: [
    { id: 'a', name: 'Vestíbulo', status: 'ACTIVE' },
    { id: 'b', name: 'Andén', status: 'INACTIVE' },
  ] }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [
    { id: '1', technicalReference: 'CAM-01', zoneId: 'a', status: 'ACTIVE' },
  ] }));
  await page.goto('/');
  const list = page.getByRole('region', { name: 'Zonas del recinto' });
  const plan = page.getByRole('region', { name: 'Plano del recinto' });
  const detail = page.getByRole('region', { name: 'Detalle de zona' });
  await expect(detail).toContainText('CAM-01');
  expect((await list.boundingBox())!.x).toBeLessThan((await plan.boundingBox())!.x);
  expect((await plan.boundingBox())!.x).toBeLessThan((await detail.boundingBox())!.x);
  await list.getByRole('button', { name: 'Andén' }).click();
  await expect(list.getByRole('button', { pressed: true })).toHaveText('Andén');
  await expect(detail.getByRole('heading', { name: 'Andén' })).toBeVisible();
  await expect(detail).toContainText('Inactiva');
  await expect(detail).toContainText('Sin cámaras asignadas');
  await expect(detail).not.toContainText('CAM-01');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.locator('html').evaluate(root => root.scrollWidth)).toBe(320);
});

test('console retries a failed zone request and handles an empty facility', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'admin@example.test', roles: ['ROLE_GLOBAL_ADMIN'] },
  }));
  await page.route('**/api/zones', route => route.fulfill({ json: [] }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [] }));
  await page.route('**/api/zones', route => route.fulfill({ status: 500 }), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar las zonas');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText('Sin planos publicados.')).toBeVisible();
  await expect(page.getByText('No hay zonas registradas.')).toBeVisible();
});

test('published plans track zone and camera selection across panels and recover from image errors', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] },
  }));
  await page.route('**/api/zones', route => route.fulfill({ json: [
    { id: 'a', name: 'Acceso', status: 'ACTIVE' },
    { id: 'b', name: 'Patio', status: 'ACTIVE' },
  ] }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [
    { id: 'c', technicalReference: 'CAM-02', zoneId: 'b', status: 'ACTIVE' },
  ] }));
  await page.route('**/api/floors', route => route.fulfill({ json: [
    { id: '0', name: 'Oculta', enabled: false, planId: 'p0' },
    { id: '1', name: 'Baja', enabled: true, planId: 'p1' },
    { id: '2', name: 'Alta', enabled: true, planId: 'p2' },
  ] }));
  await page.route('**/api/floor-plans/*', route => {
    const id = route.request().url().split('/').pop()!;
    return route.fulfill({ json: {
      plan: { id, name: 'Mapa ' + id, enabled: true, floorId: id.slice(1) },
      zones: id === 'p1' ? [{ targetId: 'b', x: 0.25, y: 0.5 }] : [],
      cameras: id === 'p1' ? [{ targetId: 'c', x: 0.75, y: 0.5 }] : [],
    } });
  });
  const image = await page.screenshot();
  await page.route('**/api/floor-plans/*/image', route => route.fulfill({ body: image, contentType: 'image/png' }));
  await page.route('**/api/floor-plans/p1/image', route => route.fulfill({ status: 500 }), { times: 1 });
  await page.goto('/');
  const plan = page.getByRole('region', { name: 'Plano del recinto' });
  await plan.getByText('Reintentar').click();
  await expect(plan.getByRole('option')).toHaveCount(2);
  const patio = page.getByRole('button', { name: 'Patio', exact: true });
  const zone = plan.getByRole('button', { name: 'Zona Patio' });
  const camera = plan.getByRole('button', { name: 'Cámara CAM-02' });
  const detail = page.getByRole('button', { name: 'CAM-02', exact: true });
  await zone.click();
  await expect(patio).toHaveAttribute('aria-pressed', 'true');
  await detail.click();
  await expect(camera).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Acceso' }).click();
  await expect(zone).toHaveAttribute('aria-pressed', 'false');
  await camera.click();
  await expect(detail).toHaveAttribute('aria-pressed', 'true');
  await expect(patio).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.locator('html').evaluate(root => root.scrollWidth)).toBe(320);
  const bounds = (await plan.getByRole('img').boundingBox())!;
  const marker = (await camera.boundingBox())!;
  expect(marker.x + marker.width / 2).toBeCloseTo(bounds.x + bounds.width * 0.75, 0);
  expect(marker.y + marker.height / 2).toBeCloseTo(bounds.y + bounds.height / 2, 0);
  await page.getByLabel('Planta').selectOption('2');
  await expect(plan.getByRole('img', { name: 'Mapa p2' })).toBeVisible();
  await expect(camera).toHaveCount(0);
  await expect(plan).toContainText('Selección sin posición');
});

test('console never requests the image of a plan withdrawn after listing floors', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] },
  }));
  await page.route('**/api/zones', route => route.fulfill({ json: [] }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [] }));
  await page.route('**/api/floors', route => route.fulfill({ json: [
    { id: '1', name: 'Baja', enabled: true, planId: 'old' },
  ] }));
  await page.route('**/api/floor-plans/old', route => route.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', enabled: false, floorId: null }, zones: [], cameras: [],
  } }));
  let requested = false;
  await page.route('**/api/floor-plans/old/image', route => {
    requested = true;
    return route.abort();
  });
  await page.goto('/');
  await expect(page.getByText('El plano ya no está publicado.')).toBeVisible();
  expect(requested).toBe(false);
});

test('restores a signed-in session and clears it after protected logout', async ({ page }) => {
  let signedIn = false;
  await page.route('**/api/auth/me', route => route.fulfill(signedIn
    ? { json: { email: 'officer@example.test', roles: ['ROLE_FIELD_OFFICER'] } }
    : { status: 401 }));
  await page.route('**/api/auth/csrf', route => route.fulfill({
    json: { headerName: 'X-CSRF-TOKEN', token: 'test-token' },
  }));
  for (const action of ['login', 'logout']) {
    await page.route('**/api/auth/' + action, route => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['x-csrf-token']).toBe('test-token');
      signedIn = action === 'login';
      return route.fulfill({ status: 204 });
    });
  }
  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill('officer@example.test');
  await page.getByLabel('Contraseña').fill('test-password');
  await page.getByLabel('Contraseña').press('Enter');
  await expect(page.getByText('Mi sesión')).toBeVisible();
  await page.reload();
  await expect(page.getByText(/officer@example.test/)).toBeVisible();
  await expect(page.getByText('Menú', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByText('Sesión cerrada.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Contraseña')).toBeVisible();
});

test('denied restoration offers a retry without exposing protected views', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ status: 403 }));
  await page.goto('/usuarios');
  await expect(page.getByRole('alert')).toContainText('Acceso denegado');
  await expect(page.getByText('Mi sesión')).toHaveCount(0);
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401 }));
  await page.getByRole('button', { name: 'Volver a comprobar' }).click();
  await expect(page.getByLabel('Contraseña')).toBeVisible();
});
