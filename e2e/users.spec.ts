import { expect, test } from './mockApi.ts';

const officerId = '4609beab-43b4-4a05-8b3a-3b9f4a5132cd';
const officer = { id: officerId, name: 'Ana Ruiz', email: 'ana@example.test', role: 'FIELD_OFFICER' };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await page.route('**/api/auth/csrf', (route) => route.fulfill({
    json: { headerName: 'X-CSRF-TOKEN', token: 'test-token' },
  }));
});

test('administrator enrolls an account, renews and copies the Spring invitation, and manages access', async ({ page, context }, info) => {
  if (info.project.name === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  else await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => { document.body.dataset.copied = value; } },
    });
  });
  await page.route('**/api/auth/me', (route) => route.fulfill({
    json: { email: 'admin@example.test', roles: ['ROLE_GLOBAL_ADMIN'] },
  }));
  let users: object[] = [];
  let invitationNumber = 0;
  await page.route('**/api/users**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: users });
    expect(request.headers()['x-csrf-token']).toBe('test-token');
    if (request.url().endsWith('/access')) {
      expect(request.method()).toBe('PUT');
      expect(request.postDataJSON()).toEqual({ role: 'MANAGER', enabled: false });
      users = [{ ...officer, role: 'MANAGER', activationStatus: 'ACTIVATED', enabled: false }];
      return route.fulfill({ status: 204 });
    }
    if (request.url().endsWith('/preauthorizations')) {
      expect(request.postDataJSON()).toEqual({ name: officer.name, email: officer.email, role: officer.role });
      users = [{ ...officer, activationStatus: 'PENDING', enabled: false }];
    } else {
      expect(request.url()).toContain(`/${officerId}/activation-invitation/renew`);
    }
    return route.fulfill({ json: {
      userId: officerId, activationUrl: `http://localhost:8080/activate#token=test-${++invitationNumber}`,
      expiresAt: '2027-01-01T10:00:00Z',
    } });
  });

  await page.goto('/usuarios');
  await page.getByText('Preautorizar o renovar').click();
  for (const name of ['Generar invitación', 'Renovar enlace']) {
    const button = page.getByRole('button', { name });
    const gap = await button.evaluate(element =>
      element.closest('form')!.getBoundingClientRect().right - element.getBoundingClientRect().right);
    expect(Math.abs(gap)).toBeLessThan(1);
  }
  await page.getByLabel('Nombre').fill(officer.name);
  await page.getByLabel('Correo electrónico').fill(officer.email);
  await page.getByLabel('Rol').selectOption(officer.role);
  await page.getByRole('button', { name: 'Generar invitación' }).click();
  await page.getByText('Ver usuarios').click();
  await page.getByLabel('Buscar por nombre').fill('Nadie');
  await expect(page.getByText('Sin coincidencias.')).toBeVisible();
  await page.getByLabel('Buscar por nombre').fill('rUIz');
  await expect(page.getByText('Pendiente de activación')).toBeVisible();
  await page.getByRole('button', { name: 'Seleccionar para renovar invitación' }).click();
  await page.getByRole('button', { name: 'Renovar enlace' }).click();
  const link = page.getByRole('link', { name: 'Abrir página de activación' });
  await expect(link).toHaveAttribute('href', 'http://127.0.0.1:5174/activate#token=test-2');
  await page.getByRole('button', { name: 'Copiar enlace' }).click();
  await expect(page.getByText('Enlace copiado.')).toBeVisible();
  if (info.project.name !== 'chromium') {
    await expect(page.locator('body')).toHaveAttribute('data-copied', 'http://127.0.0.1:5174/activate#token=test-2');
  }

  users = [{ ...officer, activationStatus: 'ACTIVATED', enabled: true }];
  await page.getByText('Ver usuarios').click();
  await page.getByRole('button', { name: 'Actualizar lista' }).click();
  const row = page.getByRole('listitem').filter({ hasText: officer.name });
  await row.getByLabel('Rol').selectOption('MANAGER');
  await row.getByLabel('Cuenta habilitada').uncheck();
  await row.getByRole('button', { name: 'Guardar cambios' }).click();
  await row.getByRole('button', { name: 'Cancelar' }).click();
  await expect(row.getByLabel('Cuenta habilitada')).toBeChecked();
  await row.getByLabel('Rol').selectOption('MANAGER');
  await row.getByLabel('Cuenta habilitada').uncheck();
  await row.getByRole('button', { name: 'Guardar cambios' }).click();
  await row.getByRole('button', { name: 'Confirmar desactivación' }).click();
  await expect(page.getByText('Cuenta deshabilitada.')).toBeVisible();
  await expect(row.getByText('MANAGER · Deshabilitada')).toBeVisible();
});

for (const role of ['GLOBAL_ADMIN', 'MANAGER']) {
  test(`${role} consults, assigns, changes and removes a primary zone`, async ({ page }) => {
    await page.route('**/api/auth/me', (route) => route.fulfill({
      json: { email: 'account@example.test', roles: [`ROLE_${role}`] },
    }));
    let directoryRequests = 0;
    await page.route('**/api/users', (route) => {
      directoryRequests++;
      return route.fulfill({ json: [{ ...officer, activationStatus: 'ACTIVATED', enabled: true }] });
    });
    await page.route('**/api/users/field-officers', (route) => route.fulfill({
      json: [{ id: officerId, name: officer.name, primaryZoneId: null }],
    }));
    await page.route('**/api/zones', (route) => route.fulfill({ json: [
      { id: 'north', name: 'Norte', status: 'ACTIVE' },
      { id: 'south', name: 'Sur', status: 'ACTIVE' },
    ] }));
    for (const path of ['floors', 'cameras', 'dashboard/active-attention', 'map/markers']) {
      await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
    }
    await page.route('**/api/dashboard/summary', route => route.fulfill({
      json: { pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
    }));
    let zoneId: string | null = null;
    await page.route(`**/api/users/${officerId}/primary-zone`, (route) => {
      const request = route.request();
      if (request.method() === 'GET') return route.fulfill({ json: { zoneId } });
      expect(request.headers()['x-csrf-token']).toBe('test-token');
      if (request.method() === 'PUT') zoneId = request.postDataJSON().zoneId;
      else {
        expect(request.method()).toBe('DELETE');
        zoneId = null;
      }
      return route.fulfill({ status: 204 });
    });

    await page.goto('/zonas-principales');
    await page.getByRole('combobox', { name: 'Efectivo', exact: true }).selectOption(officerId);
    await expect(page.getByText('Asignación actual: Sin zona principal')).toBeVisible();
    await page.getByLabel('Nueva zona principal').selectOption('north');
    await page.getByRole('button', { name: 'Asignar zona' }).click();
    await expect(page.getByText('Asignación actual: Norte')).toBeVisible();
    await page.getByLabel('Nueva zona principal').selectOption('south');
    await page.getByRole('button', { name: 'Cambiar zona' }).click();
    await expect(page.getByText('Asignación actual: Sur')).toBeVisible();
    await page.getByRole('button', { name: 'Retirar zona' }).click();
    await expect(page.getByText('Asignación actual: Sin zona principal')).toBeVisible();
    if (role === 'MANAGER') {
      await page.goto('/usuarios');
      await expect(page).toHaveURL('/');
      await expect(page.getByText('No tienes permiso para acceder a esa sección.')).toBeVisible();
      expect(directoryRequests).toBe(0);
    }
  });
}
