import { test, expect } from './mockApi.ts';

for (const role of ['ROLE_GLOBAL_ADMIN', 'ROLE_MANAGER', 'ROLE_FIELD_OFFICER']) {
  test(role + ' fits the mobile viewport and opens authorized navigation', async ({ page }) => {
    await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'mobile@example.test', roles: [role] } }));
    for (const path of ['notifications', 'dashboard/active-attention', 'map/markers', 'cameras', 'floors?activeOnly=true']) {
      await page.route('**/api/' + path, route => route.fulfill({ json: [] }));
    }
    await page.route('**/api/dashboard/summary', route => route.fulfill({
      json: { pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [] },
    }));
    await page.route('**/api/cases/**', route => route.fulfill({ json: [] }));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: role === 'ROLE_FIELD_OFFICER' ? 'Mis incidencias' : 'Resumen operativo' })).toBeVisible();
    await expect(page.getByText('Menú', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Archivo de casos' })).toBeVisible();
    await page.getByRole('link', { name: 'Archivo de casos' }).click();
    await expect(page.getByRole('heading', { name: 'Archivo de casos' })).toBeVisible();
    await expect(page.getByText('Casos archivados · 0')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator('header').first()).not.toContainText(role);
    await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(role === 'ROLE_GLOBAL_ADMIN' ? 1 : 0);
    await page.getByRole('link', { name: 'GIACPE' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByText('Sin actividad pendiente.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerWidth),
    );
  });
}
