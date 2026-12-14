import { expect, test } from '@playwright/test';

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
  const current = page.getByRole('navigation', { name: 'Recinto' }).locator('[aria-current="page"]');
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
  await page.route('**/api/zones', route => route.fulfill({ status: 500 }), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar las zonas');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText('No hay zonas registradas.')).toBeVisible();
});
