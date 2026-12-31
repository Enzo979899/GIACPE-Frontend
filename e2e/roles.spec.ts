import { test, expect } from './mockApi.ts';

for (const role of ['ROLE_GLOBAL_ADMIN', 'ROLE_MANAGER', 'ROLE_FIELD_OFFICER', 'ROLE_UNKNOWN']) {
  test(role + ' respects protected routes and navigation', async ({ page }) => {
    await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'role@example.test', roles: [role] } }));
    for (const path of ['notifications', 'dashboard/active-attention', 'map/markers', 'cameras', 'floors?activeOnly=true', 'users', 'users/field-officers', 'floor-plans', 'floors']) {
      await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
    }
    await page.route('**/api/dashboard/summary', route => route.fulfill({
      json: { pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
    }));
    const forbidden: string[] = [];
    const denied = role === 'ROLE_GLOBAL_ADMIN' ? [] : role === 'ROLE_MANAGER'
      ? ['/usuarios'] : role === 'ROLE_FIELD_OFFICER'
        ? ['/usuarios', '/planos', '/plantas', '/camaras', '/asignaciones']
        : ['/usuarios', '/planos', '/plantas', '/camaras', '/asignaciones', '/archivo'];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (role !== 'ROLE_GLOBAL_ADMIN' && /^\/api\/users(?:$|\/preauthorizations)/.test(path)) forbidden.push(path);
      if (role === 'ROLE_FIELD_OFFICER' && /^\/api\/(floor-plans|cameras|floors|map|dashboard\/summary)(?:\/|$)/.test(path)) forbidden.push(path);
    });
    for (const path of denied) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/$/);
      if (role !== 'ROLE_UNKNOWN') await expect(page.getByText('No tienes permiso para acceder a esa sección.')).toBeVisible();
      else await expect(page.getByText('Tu cuenta no tiene acceso a la consola.')).toBeVisible();
    }
    if (role === 'ROLE_GLOBAL_ADMIN') {
      await page.goto('/usuarios');
      await expect(page.getByText('No hay usuarios.')).toBeVisible();
    }
    if (role === 'ROLE_MANAGER') {
      await page.goto('/plantas');
      await expect(page.getByRole('heading', { name: 'Plantas' })).toBeVisible();
      await expect(page.getByRole('button', { name: /guardar planta|archivar planta/i })).toHaveCount(0);
    }
    expect(forbidden).toEqual([]);
  });
}
