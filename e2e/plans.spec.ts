import { expect, test, type Page } from './mockApi.ts';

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
  await page.route('**/api/dashboard/summary', r => r.fulfill({ json: {
    pendingAlerts: 0, activeIncidents: 0, pendingHumanReports: 0, pendingReports: [],
  } }));
  for (const path of ['dashboard/active-attention', 'map/markers', 'zones', 'cameras']) {
    await page.route('**/api/' + path, r => r.fulfill({ json: [] }));
  }
  await page.route('**/api/floor-plans/old', r => r.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', floorId: 'a', enabled: true }, cameras: [], zones: [],
  } }));
  await page.route('**/api/floor-plans/old/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await setup(page, 'ROLE_MANAGER');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('No tienes permiso para acceder a esa sección.')).toBeVisible();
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

async function edit(page: Page) {
  await setup(page);
  await page.route('**/api/cameras', r => r.fulfill({ json: [{ id: 'C1', technicalReference: 'Entrada' }] }));
  await page.route('**/api/zones', r => r.fulfill({ json: [{ id: 'Z1', name: 'Patio' }] }));
  await page.getByText('Editar posiciones').click();
  await page.getByLabel('Plano para editar').selectOption('new');
}

test('repositions a camera proportionally across desktop and mobile', async ({ page }) => {
  await edit(page);
  await page.route('**/api/floor-plans/new/cameras/C1', r => {
    const { x, y } = r.request().postDataJSON();
    expect(r.request().method()).toBe('PUT');
    expect(r.request().headers()['x-csrf']).toBe('test');
    expect(x).toBeCloseTo(0.25, 2);
    expect(y).toBeCloseTo(0.75, 2);
    return r.fulfill({ json: { targetId: 'C1', x, y } });
  });
  const choice = page.getByLabel('Cámara o zona');
  await choice.selectOption({ label: 'Cámara Entrada' });
  await expect(page.getByLabel('X horizontal')).toHaveValue('30');
  const map = page.getByLabel('Situar en el plano');
  const bounds = (await map.boundingBox())!;
  await map.click({ position: { x: bounds.width / 4, y: bounds.height * 0.75 } });
  await page.getByText('Guardar posición').click();
  await expect(page.getByText(/Posición guardada/)).toBeVisible();
  await choice.selectOption({ label: 'Zona Patio' });
  await expect(page.getByLabel('X horizontal')).toHaveValue('');
  await choice.selectOption({ label: 'Cámara Entrada' });
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 812 });
    const image = (await page.getByAltText('Nuevo').boundingBox())!;
    const marker = (await page.getByLabel('Posición de Cámara Entrada').boundingBox())!;
    expect((marker.x + marker.width / 2 - image.x) / image.width).toBeCloseTo(0.25, 2);
    expect((marker.y + marker.height / 2 - image.y) / image.height).toBeCloseTo(0.75, 2);
  }
});

test('places a zone on a published plan at the inclusive limits', async ({ page }) => {
  await edit(page);
  await page.route('**/api/floor-plans/old', r => r.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', floorId: 'a', enabled: true }, cameras: [], zones: [],
  } }));
  await page.route('**/api/floor-plans/old/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/floor-plans/old/zones/Z1', r => {
    expect(r.request().postDataJSON()).toEqual({ x: 0, y: 1 });
    return r.fulfill({ json: { targetId: 'Z1', x: 0, y: 1 } });
  });
  await page.getByLabel('Plano para editar').selectOption('old');
  await page.getByLabel('Cámara o zona').selectOption({ label: 'Zona Patio' });
  await page.getByLabel('X horizontal').fill('0');
  await page.getByLabel('Y vertical').fill('101');
  await expect(page.getByText('Guardar posición')).toBeDisabled();
  await page.getByLabel('Y vertical').fill('100');
  await page.getByText('Guardar posición').click();
  await expect(page.getByText('Posición guardada · Zona Patio')).toBeVisible();
});

test('keeps unsaved coordinates after a conflict and resets publication review', async ({ page }) => {
  await edit(page);
  await page.route('**/api/floor-plans/new/cameras/C1', r => r.fulfill({ status: 409 }));
  await page.getByLabel('Cámara o zona').selectOption({ label: 'Cámara Entrada' });
  await page.getByLabel('X horizontal').fill('52.5');
  await page.getByText('Guardar posición').click();
  await expect(page.getByText(/Conflicto de posición/)).toBeVisible();
  await expect(page.getByLabel('X horizontal')).toHaveValue('52.5');
  await page.getByText('Volver a planos').click();
  await page.getByLabel('Planta de destino').selectOption('a');
  await page.getByLabel('Plano sin asignar').selectOption('new');
  await page.getByRole('checkbox').check();
  await page.getByText('Editar posiciones').click();
  await page.getByText('Volver a planos').click();
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  await expect(page.getByText('Sustituir plano')).toBeDisabled();
});
