import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const { E2E_EMAIL, E2E_PASSWORD } = env;

test('signs in, keeps the session after reload, and signs out', async ({ page }) => {
  if (!E2E_EMAIL || !E2E_PASSWORD) {
    throw new Error('Set E2E_EMAIL and E2E_PASSWORD to the credentials of a test backend account.');
  }

  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill(E2E_EMAIL);
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Mi sesión' })).toBeVisible();

  await page.reload();
  await expect(page.getByText(E2E_EMAIL, { exact: false })).toBeVisible();

  await page.getByText('Menú', { exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
});

test('shows an error for invalid credentials', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill('unknown-user@example.test');
  await page.getByLabel('Contraseña').fill('invalid-password');
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page.getByRole('status')).toHaveText('Credenciales incorrectas o cuenta sin activar.');
});
