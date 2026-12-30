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
  let failPreauthorization = true;
  let failRenewal = true;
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
      if (failPreauthorization) {
        failPreauthorization = false;
        return route.fulfill({ status: 503 });
      }
      users = [{ ...officer, activationStatus: 'PENDING', enabled: false }];
    } else {
      expect(request.url()).toContain(`/${officerId}/activation-invitation/renew`);
      if (failRenewal) {
        failRenewal = false;
        return route.fulfill({ status: 503 });
      }
    }
    return route.fulfill({ json: {
      userId: officerId, activationUrl: `http://localhost:8080/activate#token=test-${++invitationNumber}`,
      expiresAt: '2027-01-01T10:00:00Z',
    } });
  });

  await page.goto('/usuarios');
  await page.getByText('Invitar usuario').click();
  await expect(page.getByRole('button', { name: 'Actualizar lista' })).toHaveCount(0);
  await expect(page.getByLabel('ID de usuario')).toHaveCount(0);
  await page.getByLabel('Nombre').fill(officer.name);
  await page.getByLabel('Correo electrónico').fill(officer.email);
  await page.getByLabel('Rol').selectOption(officer.role);
  await page.locator('form').first().getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(page.getByText('No se pudo enviar el correo. Inténtalo de nuevo')).toBeVisible();
  await expect(page.getByLabel('Nombre')).toHaveValue(officer.name);
  await expect(page.getByLabel('Correo electrónico')).toHaveValue(officer.email);
  await expect(page.getByLabel('Rol')).toHaveValue(officer.role);
  await page.locator('form').first().getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(page.getByText('Invitación enviada por correo.')).toBeVisible();
  await page.getByText('Ver usuarios').click();
  await page.getByLabel('Buscar por nombre').fill('Nadie');
  await expect(page.getByText('Sin coincidencias.')).toBeVisible();
  await page.getByLabel('Buscar por nombre').fill('rUIz');
  await expect(page.getByText('Pendiente de activación', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Renovar invitación' }).click();
  await page.locator('form').nth(1).getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(page.getByText('No se pudo enviar el correo. Inténtalo de nuevo')).toBeVisible();
  await page.locator('form').nth(1).getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(page.getByText('Invitación enviada por correo.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir página de activación' })).toHaveCount(0);
  await expect(page.getByLabel('Enlace', { exact: true })).toHaveValue('http://127.0.0.1:5174/activate#token=test-2');
  await page.getByRole('button', { name: 'Copiar enlace' }).click();
  await expect(page.getByText('Enlace copiado.')).toBeVisible();
  if (info.project.name !== 'chromium') {
    await expect(page.locator('body')).toHaveAttribute('data-copied', 'http://127.0.0.1:5174/activate#token=test-2');
  }

  users = [{ ...officer, activationStatus: 'ACTIVATED', enabled: true }];
  await page.getByText('Ver usuarios').click();
  await page.getByRole('button', { name: 'Actualizar lista' }).click();
  await page.getByRole('button', { name: /Ana Ruiz/ }).click();
  const row = page.getByRole('region', { name: 'Detalle de usuario' });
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
  await expect(row.getByText('Gestor · Deshabilitada')).toBeVisible();
});

for (const role of ['GLOBAL_ADMIN', 'MANAGER']) {
  test(`${role} consults, assigns, changes and removes a floor assignment`, async ({ page }) => {
    await page.route('**/api/auth/me', (route) => route.fulfill({
      json: { email: 'account@example.test', roles: [`ROLE_${role}`] },
    }));
    let directoryRequests = 0;
    await page.route('**/api/users', (route) => {
      directoryRequests++;
      return route.fulfill({ json: [{ ...officer, activationStatus: 'ACTIVATED', enabled: true }] });
    });
    await page.route('**/api/users/field-officers', (route) => route.fulfill({
      json: [{ id: officerId, name: officer.name, floorId: null }],
    }));
    await page.route('**/api/floors', (route) => route.fulfill({ json: [
      { id: 'north', name: 'Norte', enabled: true },
      { id: 'south', name: 'Sur', enabled: true },
    ] }));
    for (const path of ['floors?activeOnly=true', 'cameras', 'dashboard/active-attention', 'map/markers']) {
      await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
    }
    await page.route('**/api/dashboard/summary', route => route.fulfill({
      json: { pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
    }));
    let floorId: string | null = null;
    await page.route(`**/api/users/${officerId}/floor`, (route) => {
      const request = route.request();
      if (request.method() === 'GET') return route.fulfill({ json: { floorId } });
      expect(request.headers()['x-csrf-token']).toBe('test-token');
      if (request.method() === 'PUT') floorId = request.postDataJSON().floorId;
      else {
        expect(request.method()).toBe('DELETE');
        floorId = null;
      }
      return route.fulfill({ status: 204 });
    });

    await page.goto('/asignaciones');
    await page.getByRole('button', { name: /Ana Ruiz.*Sin planta/ }).click();
    await expect(page.getByText('Asignación actual: Sin planta')).toBeVisible();
    await page.getByLabel('Nueva planta').selectOption('north');
    await page.getByRole('button', { name: 'Asignar planta' }).click();
    await expect(page.getByText('Asignación actual: Norte')).toBeVisible();
    await page.getByLabel('Nueva planta').selectOption('south');
    await page.getByRole('button', { name: 'Cambiar planta' }).click();
    await expect(page.getByText('Asignación actual: Sur')).toBeVisible();
    await page.getByRole('button', { name: 'Retirar planta' }).click();
    await expect(page.getByText('Asignación actual: Sin planta')).toBeVisible();
    if (role === 'MANAGER') {
      await page.goto('/usuarios');
      await expect(page).toHaveURL('/');
      await expect(page.getByText('No tienes permiso para acceder a esa sección.')).toBeVisible();
      expect(directoryRequests).toBe(0);
    }
  });
}

test('account filters combine role, email and status without enabling self-edits', async ({ page }) => {
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'admin@example.test', roles: ['ROLE_GLOBAL_ADMIN'] } }));
  await page.route('**/api/users', r => r.fulfill({ json: [
    { ...officer, enabled: true, activationStatus: 'ACTIVATED' },
    { id: 'admin', name: 'Raquel', email: 'admin@example.test', role: 'GLOBAL_ADMIN', enabled: true, activationStatus: 'ACTIVATED' },
  ] }));
  await page.goto('/usuarios');
  await page.getByLabel('Buscar por nombre o correo').fill('@example.test');
  await page.getByLabel('Filtrar por rol').selectOption('GLOBAL_ADMIN');
  await page.getByRole('button', { name: 'Habilitadas 1', exact: true }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: /Raquel/ }).click();
  await expect(page.getByText(/Tu cuenta/)).toBeVisible();
  await expect(page.getByLabel('Cuenta habilitada')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Archivar usuario/ })).toHaveCount(0);
});
