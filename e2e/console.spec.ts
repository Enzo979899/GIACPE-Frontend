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
