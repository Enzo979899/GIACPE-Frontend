import { test, expect } from './mockApi.ts';

for (const role of ['ROLE_GLOBAL_ADMIN', 'ROLE_MANAGER', 'ROLE_FIELD_OFFICER']) {
  test(role + ' fits the mobile viewport and opens authorized navigation', async ({ page }) => {
    await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'mobile@example.test', roles: [role] } }));
    for (const path of ['notifications', 'dashboard/active-attention', 'map/markers', 'zones', 'cameras', 'floors']) {
      await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
    }
    await page.route('**/api/dashboard/summary', route => route.fulfill({
      json: { pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
    }));
    await page.route('**/api/incidents?archived=true', route => route.fulfill({ json: [] }));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: role === 'ROLE_FIELD_OFFICER' ? 'Mis incidencias' : 'Resumen operativo' })).toBeVisible();
    await page.getByText('Menú', { exact: true }).click();
    await expect(page.getByRole('link', { name: 'Archivo de casos' })).toBeVisible();
    await page.getByRole('link', { name: 'Archivo de casos' }).click();
    await expect(page.getByRole('heading', { name: 'Archivo de casos' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerWidth),
    );
  });
}
