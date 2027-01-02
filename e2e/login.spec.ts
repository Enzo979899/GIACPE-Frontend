import { test, expect } from './mockApi.ts';

test('signs in, keeps the session after reload, and signs out', async ({ page }) => {
  let signedIn = false;
  await page.route('**/api/auth/me', route => route.fulfill(signedIn
    ? { json: { email: 'test@example.test', roles: ['ROLE_FIELD_OFFICER'] } } : { status: 401 }));
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.route('**/api/auth/login', route => {
    expect(route.request().headers()['x-csrf']).toBe('test');
    expect(route.request().postDataJSON()).toEqual({ email: 'test@example.test', password: 'test-password' });
    signedIn = true;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/auth/logout', route => {
    expect(route.request().headers()['x-csrf']).toBe('test');
    signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/dashboard/active-attention', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill('test@example.test');
  await page.getByLabel('Contraseña').fill('test-password');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Mi sesión' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('test@example.test', { exact: false })).toBeVisible();
  await expect(page.getByText('Menú', { exact: true })).toHaveCount(0);
  const logout = page.getByRole('button', { name: 'Cerrar sesión' });
  const dialog = page.getByRole('dialog', { name: 'Cerrar sesión' });
  for (const dismiss of ['cross', 'escape', 'outside']) {
    await logout.click();
    await dialog.getByText('¿Seguro que quieres cerrar la sesión?').click();
    await expect(dialog).toBeVisible();
    if (dismiss === 'outside') await page.mouse.click(2, 2);
    else if (dismiss === 'escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(logout).toBeFocused();
    expect(signedIn).toBe(true);
  }
  await logout.click();
  await dialog.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
});

test('shows an error for invalid credentials', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401 }));
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.route('**/api/auth/login', route => route.fulfill({ status: 401 }));
  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill('unknown-user@example.test');
  await page.getByLabel('Contraseña').fill('invalid-password');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('status')).toHaveText('Credenciales incorrectas o cuenta sin activar.');
});
