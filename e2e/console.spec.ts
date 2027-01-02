import { expect, test } from './mockApi.ts';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [] }));
  await page.route('**/api/dashboard/summary', route => route.fulfill({ json: {
    pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [],
  } }));
  await page.route('**/api/map/markers', route => route.fulfill({ json: [] }));
  await page.route('**/api/plans?activeOnly=true', route => route.fulfill({ json: [] }));
  await page.route('**/api/video-analysis/jobs', route => route.fulfill({ json: [] }));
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
  await page.route('**/api/plans?archived=true', route => route.fulfill({ json: [] }));
  await page.route('**/api/cameras**', route => route.fulfill({ json: [] }));
  await page.route('**/api/plans', r => r.fulfill({ json: [] }));
  await page.goto('/planos');
  await expect(page.getByRole('link', { name: 'Zonas' })).toHaveCount(0);
  const current = page.getByRole('navigation', { name: 'Gestión de planos' }).locator('[aria-current="page"]');
  await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Recinto', exact: true })).toBeVisible();
  await expect(current).toHaveText('Planos');
  await page.getByRole('link', { name: 'Cámaras', exact: true }).click();
  await expect(current).toHaveText('Cámaras');
});

test('console shows the selected plan and its cameras alongside the plan', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] },
  }));
  const image = await page.screenshot();
  const plans = [{ id: 'a', name: 'Vestíbulo', enabled: true },
    { id: 'b', name: 'Andén', enabled: true }];
  await page.route('**/api/plans?activeOnly=true', route => route.fulfill({ json: plans }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [
    { id: '1', technicalReference: 'CAM-01', status: 'ACTIVE' },
  ] }));
  for (const plan of plans) {
    await page.route('**/api/plans/' + plan.id, route => route.fulfill({ json: {
      plan: { id: plan.id, enabled: true, name: 'Plano ' + plan.name },
      cameras: plan.id === 'a' ? [{ targetId: '1', x: 0.4, y: 0.3 }] : [],
    } }));
  }
  await page.route('**/api/plans/*/image', route => route.fulfill({ body: image, contentType: 'image/png' }));
  await page.goto('/');
  const list = page.getByRole('region', { name: 'Planos activos' });
  const plan = page.getByRole('region', { name: 'Plano del recinto' });
  const queue = page.getByRole('region', { name: /Atención activa/ });
  await expect(plan.getByRole('button', { name: 'Cámara CAM-01' })).toBeVisible();
  expect((await queue.boundingBox())!.x).toBeLessThan((await plan.boundingBox())!.x);
  expect((await queue.boundingBox())!.y).toBe((await plan.boundingBox())!.y);
  await list.getByRole('button', { name: 'Andén' }).click();
  await expect(list.getByRole('button', { name: 'Andén' })).toHaveAttribute('aria-pressed', 'true');
  await expect(plan.getByAltText('Plano Andén')).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Cámara CAM-01' })).toHaveCount(0);
  await expect(plan).not.toContainText('CAM-01');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.locator('html').evaluate(root => root.scrollWidth)).toBe(320);
});

test('console retries a failed plan request and handles an empty facility', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'admin@example.test', roles: ['ROLE_GLOBAL_ADMIN'] },
  }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [] }));
  await page.route('**/api/plans?activeOnly=true', route => route.fulfill({ status: 500 }), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar los planos');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText('Sin planos publicados.')).toBeVisible();
  await expect(page.getByText('No hay planos activos.')).toBeVisible();
});

test('published plans track plan and camera selection across panels and recover from image errors', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] },
  }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [
    { id: 'c', technicalReference: 'CAM-02', status: 'ACTIVE' },
  ] }));
  await page.route('**/api/plans?activeOnly=true', route => route.fulfill({ json: [
    { id: 'p0', name: 'Oculta', enabled: false },
    { id: 'p1', name: 'Baja', enabled: true },
    { id: 'p2', name: 'Alta', enabled: true },
  ] }));
  await page.route('**/api/plans/*', route => {
    const id = route.request().url().split('/').pop()!;
    return route.fulfill({ json: {
      plan: { id, name: 'Mapa ' + id, enabled: true, },
      cameras: id === 'p1' ? [{ targetId: 'c', x: 0.75, y: 0.5 }] : [],
    } });
  });
  const image = await page.screenshot();
  await page.route('**/api/plans/*/image', route => route.fulfill({ body: image, contentType: 'image/png' }));
  await page.route('**/api/plans/p1/image', route => route.fulfill({ status: 500 }), { times: 1 });
  await page.goto('/');
  const plan = page.getByRole('region', { name: 'Plano del recinto' });
  await plan.getByText('Reintentar').click();
  const plans = page.getByRole('region', { name: 'Planos activos' });
  await expect(plans.getByRole('button')).toHaveText(['Baja', 'Alta']);
  const camera = plan.getByRole('button', { name: 'Cámara CAM-02' });
  await camera.click();
  await expect(page.getByRole('dialog')).toContainText('CAM-02');
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await expect(camera).toHaveAttribute('aria-pressed', 'true');
  await camera.click();
  await expect(page.getByRole('dialog')).toContainText('CAM-02');
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await expect(camera).toBeFocused();
  await expect(plans.getByRole('button', { name: 'Baja' })).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.locator('html').evaluate(root => root.scrollWidth)).toBe(320);
  const bounds = (await plan.getByRole('img').boundingBox())!;
  const marker = (await camera.boundingBox())!;
  expect(marker.x + marker.width / 2).toBeCloseTo(bounds.x + bounds.width * 0.75, 0);
  expect(marker.y + marker.height / 2).toBeCloseTo(bounds.y + bounds.height / 2, 0);
  await plans.getByRole('button', { name: 'Alta' }).click();
  await expect(plan.getByRole('img', { name: 'Mapa p2' })).toBeVisible();
  await expect(camera).toHaveCount(0);
});

test('console never requests the image of a plan withdrawn after listing plans', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] },
  }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [] }));
  await page.route('**/api/plans?activeOnly=true', route => route.fulfill({ json: [
    { id: 'old', name: 'Baja', enabled: true },
  ] }));
  await page.route('**/api/plans/old', route => route.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', enabled: false }, cameras: [],
  } }));
  let requested = false;
  await page.route('**/api/plans/old/image', route => {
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
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar sesión' }).click();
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
