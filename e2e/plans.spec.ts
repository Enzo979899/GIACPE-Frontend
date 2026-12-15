import { expect, test, type Page } from '@playwright/test';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const plan = { name: 'Nuevo', id: 'new', floorId: null, enabled: false };

async function setup(page: Page, role = 'ROLE_GLOBAL_ADMIN') {
  await page.route('**/api/notifications', r => r.fulfill({ json: [] }));
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'admin@example.test', roles: [role] } }));
  await page.route('**/api/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.route('**/api/floors', r => r.fulfill({ json: [
    { id: 'a', name: 'Baja', planId: 'old', enabled: true },
    { id: 'b', name: 'Alta', planId: null, enabled: false },
  ] }));
  await page.route('**/api/floor-plans', r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: [plan, { id: 'old', name: 'Anterior', floorId: 'a' }] });
    expect(r.request().headers()['x-csrf']).toBe('test');
    expect(r.request().headers()['content-type']).toContain('multipart/form-data');
    expect(r.request().postDataBuffer()?.toString()).toContain('name="image"; filename="plano.png"');
    return r.fulfill({ status: 201, json: plan });
  });
  await page.route('**/api/floor-plans/new', r => r.fulfill({ json: {
    plan, cameras: [{ targetId: 'C1', x: 0.3, y: 0.5 }], zones: [],
  } }));
  await page.route('**/api/floor-plans/new/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.goto('/planos');
}

test('upload and first publication on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await setup(page);
  await page.route('**/api/floors/b/plan', r => {
    expect(r.request().method()).toBe('PUT');
    expect(r.request().headers()['x-csrf']).toBe('test');
    expect(r.request().postDataJSON()).toEqual({ planId: 'new', positionsReviewed: false });
    return r.fulfill({ json: { id: 'b', planId: 'new' } });
  });
  await page.getByLabel('Nombre del plano').fill('Nuevo');
  await page.getByLabel(/Imagen PNG/).setInputFiles({ name: 'plano.png', mimeType: 'image/png', buffer: png });
  await page.getByText('Cargar plano', { exact: true }).click();
  await expect(page.getByText('Plano cargado sin publicar.')).toBeVisible();
  await page.getByLabel('Planta de destino').selectOption('b');
  await page.getByText('Publicar plano').click();
  await expect(page.getByText('Plano publicado en Alta.')).toBeVisible();
});

test('replacement requires fresh review and reports conflicts', async ({ page }) => {
  await setup(page);
  await page.route('**/api/floors/a/plan', r => {
    expect(r.request().postDataJSON()).toEqual({ planId: 'new', positionsReviewed: true });
    return r.fulfill({ status: 409 });
  });
  const floor = page.getByLabel('Planta de destino');
  await floor.selectOption('a');
  await page.getByLabel('Plano sin asignar').selectOption('new');
  await expect(page.getByText(/Cámara C1/)).toBeVisible();
  const button = page.getByText('Sustituir plano');
  await expect(button).toBeDisabled();
  await page.getByRole('checkbox').check();
  await floor.selectOption('b');
  await floor.selectOption('a');
  await expect(button).toBeDisabled();
  await page.getByRole('checkbox').check();
  await button.click();
  await expect(page.getByText(/Conflicto al guardar/)).toBeVisible();
  await expect(button).toBeDisabled();
});

test('manager cannot open plan administration', async ({ page }) => {
  await setup(page, 'ROLE_MANAGER');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Planos' })).toHaveCount(0);
});

test('reviewed replacement publishes the selected plan', async ({ page }) => {
  await setup(page);
  await page.route('**/api/floors/a/plan', r => {
    expect(r.request().postDataJSON()).toEqual({ planId: 'new', positionsReviewed: true });
    return r.fulfill({ json: { id: 'a', planId: 'new' } });
  });
  await page.getByLabel('Planta de destino').selectOption('a');
  await page.getByLabel('Plano sin asignar').selectOption('new');
  await page.getByRole('checkbox').check();
  await page.getByText('Sustituir plano').click();
  await expect(page.getByText('Plano publicado en Baja.')).toBeVisible();
  await expect(page.getByText('Sustituir plano')).toHaveCount(0);
});
