import { test, expect } from './mockApi.ts';

for (const role of ['ROLE_GLOBAL_ADMIN', 'ROLE_MANAGER', 'ROLE_FIELD_OFFICER', 'ROLE_UNKNOWN']) {
  test(role + ' respects protected routes and navigation', async ({ page }) => {
    await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'role@example.test', roles: [role] } }));
    for (const path of ['notifications', 'dashboard/active-attention', 'map/markers', 'zones', 'cameras', 'floors', 'users', 'users/field-officers']) {
      await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
    }
    await page.route('**/api/dashboard/summary', route => route.fulfill({
      json: { pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
    }));
    const forbidden: string[] = [];
    const denied = role === 'ROLE_GLOBAL_ADMIN' ? [] : role === 'ROLE_MANAGER'
      ? ['/usuarios', '/planos'] : role === 'ROLE_FIELD_OFFICER'
        ? ['/usuarios', '/planos', '/zonas', '/camaras', '/zonas-principales']
        : ['/usuarios', '/planos', '/zonas', '/camaras', '/zonas-principales', '/archivo'];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (role !== 'ROLE_GLOBAL_ADMIN' && /^\/api\/users(?:$|\/preauthorizations)/.test(path)) forbidden.push(path);
      if (role === 'ROLE_FIELD_OFFICER' && /^\/api\/(zones|cameras|floors|map|dashboard\/summary)(?:\/|$)/.test(path)) forbidden.push(path);
    });
    for (const path of denied) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/$/);
      if (role !== 'ROLE_UNKNOWN') await expect(page.getByText('No tienes permiso para acceder a esa sección.')).toBeVisible();
      else await expect(page.getByText('Tu cuenta no tiene acceso a la consola.')).toBeVisible();
    }
    if (role === 'ROLE_GLOBAL_ADMIN') {
      await page.goto('/usuarios');
      await expect(page.getByRole('heading', { name: 'Usuarios' })).toBeVisible();
    }
    if (role === 'ROLE_MANAGER') {
      await page.goto('/zonas');
      await expect(page.getByRole('heading', { name: 'Zonas' })).toBeVisible();
      await expect(page.getByRole('button', { name: /crear zona|editar zona|desactivar zona/i })).toHaveCount(0);
    }
    expect(forbidden).toEqual([]);
  });
}
