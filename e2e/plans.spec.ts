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
  await page.route('**/api/floor-plans?archived=true', r => r.fulfill({ json: [] }));
  await page.route('**/api/floor-plans', r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: [plan, { id: 'old', name: 'Anterior', floorId: 'a', enabled: true }] });
    expect(r.request().headers()['x-csrf']).toBe('test');
    expect(r.request().headers()['content-type']).toContain('multipart/form-data');
    expect(r.request().postDataBuffer()?.toString()).toContain('name="image"; filename="plano.png"');
    return r.fulfill({ status: 201, json: plan });
  });
  await page.route('**/api/floor-plans/new', r => r.fulfill({ json: {
    plan, cameras: [{ targetId: 'C1', x: 0.3, y: 0.5 }],
  } }));
  await page.route('**/api/floor-plans/new/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/cameras', r => r.fulfill({ json: [] }));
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
  await page.getByRole('button', { name: 'Cargar o asignar plano' }).click();
  const upload = page.getByRole('button', { name: 'Cargar plano' });
  await expect(upload).toBeDisabled();
  await page.getByLabel('Nombre del plano').fill('Nuevo');
  await expect(upload).toBeDisabled();
  await page.getByLabel(/Imagen PNG/).setInputFiles({ name: 'vacío.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  await expect(upload).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('vacío');
  await page.getByLabel(/Imagen PNG/).setInputFiles({ name: 'plano.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('Nombre del plano').fill('   ');
  await expect(upload).toBeDisabled();
  await page.getByLabel('Nombre del plano').fill('Nuevo');
  await upload.click();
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
  await page.getByRole('button', { name: 'Cargar o asignar plano' }).click();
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

test('manager can preview plans without administration controls', async ({ page }) => {
  await setup(page, 'ROLE_MANAGER');
  await page.getByRole('button', { name: /Nuevo.*Sin asignar/ }).click();
  await expect(page.getByAltText('Nuevo')).toBeVisible();
  await expect(page.getByRole('button', { name: /Activar|Archivar|Cargar plano|Editar posiciones|Publicar/ })).toHaveCount(0);
});

test('reviewed replacement publishes the selected plan', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Cargar o asignar plano' }).click();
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

async function openEditor(page: Page, name = 'Nuevo') {
  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button').click();
  await page.getByRole('button', { name: 'Editar posiciones' }).click();
}

async function edit(page: Page, name = 'Nuevo') {
  await setup(page);
  await page.route('**/api/cameras', r => r.fulfill({ json: [{ id: 'C1', technicalReference: 'Entrada' }] }));
  await openEditor(page, name);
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
  const choice = page.getByRole('combobox', { name: 'Cámara', exact: true });
  await choice.selectOption({ label: 'Cámara Entrada' });
  await expect(page.getByLabel('X horizontal')).toHaveValue('30');
  const map = page.getByLabel('Situar en el plano');
  const bounds = (await map.boundingBox())!;
  await map.click({ position: { x: bounds.width / 4, y: bounds.height * 0.75 } });
  await page.getByText('Guardar posición').click();
  await expect(page.getByText(/Posición guardada/)).toBeVisible();
  await choice.selectOption('');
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

test('removes a camera position from an unpublished plan', async ({ page }) => {
  await edit(page);
  await page.route('**/api/floor-plans/new/cameras/C1', route => {
    expect(route.request().method()).toBe('DELETE');
    expect(route.request().headers()['x-csrf']).toBe('test');
    return route.fulfill({ status: 204 });
  });
  await page.getByRole('combobox', { name: 'Cámara', exact: true }).selectOption('C1');
  await page.getByRole('button', { name: /Retirar posición/ }).click();
  await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
  await expect(page.getByText('Posición retirada.')).toBeVisible();
  await expect(page.getByLabel('X horizontal')).toHaveValue('');
  await expect(page.getByText('Guardar posición')).toBeDisabled();
});

test('places a camera on a published plan at the inclusive limits', async ({ page }) => {
  await page.route('**/api/floor-plans/old', r => r.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', floorId: 'a', enabled: true }, cameras: [],
  } }));
  await page.route('**/api/floor-plans/old/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/floor-plans/old/cameras/C1', r => {
    expect(r.request().postDataJSON()).toEqual({ x: 0, y: 1 });
    return r.fulfill({ json: { targetId: 'C1', x: 0, y: 1 } });
  });
  await edit(page, 'Anterior');
  await page.getByRole('combobox', { name: 'Cámara', exact: true }).selectOption({ label: 'Cámara Entrada' });
  await page.getByLabel('X horizontal').fill('0');
  await page.getByLabel('Y vertical').fill('101');
  await expect(page.getByText('Guardar posición')).toBeDisabled();
  await page.getByLabel('Y vertical').fill('100');
  await page.getByText('Guardar posición').click();
  await expect(page.getByText('Posición guardada · Cámara Entrada')).toBeVisible();
});

test('keeps unsaved coordinates after a conflict and resets publication review', async ({ page }) => {
  await edit(page);
  await page.route('**/api/floor-plans/new/cameras/C1', r => r.fulfill({ status: 409 }));
  await page.getByRole('combobox', { name: 'Cámara', exact: true }).selectOption({ label: 'Cámara Entrada' });
  await page.getByLabel('X horizontal').fill('52.5');
  await page.getByText('Guardar posición').click();
  await expect(page.getByText(/Conflicto de posición/)).toBeVisible();
  await expect(page.getByLabel('X horizontal')).toHaveValue('52.5');
  await page.getByText('Volver a planos').click();
  await page.getByRole('button', { name: 'Cargar o asignar plano' }).click();
  await page.getByLabel('Planta de destino').selectOption('a');
  await page.getByLabel('Plano sin asignar').selectOption('new');
  await page.getByRole('checkbox').check();
  await openEditor(page);
  await page.getByText('Volver a planos').click();
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  await expect(page.getByText('Sustituir plano')).toBeDisabled();
});

test('recovers an archived plan and opens reassignment', async ({ page }) => {
  await setup(page);
  await page.route('**/api/floor-plans?archived=true', r => r.fulfill({ json: [plan] }));
  await page.route('**/api/floor-plans/new/restoration', r => {
    expect(r.request().method()).toBe('PUT');
    return r.fulfill({ status: 204 });
  });
  await page.getByRole('button', { name: 'Actualizar datos' }).click();
  await page.getByRole('button', { name: /Archivados 1/ }).click();
  await page.getByRole('button', { name: 'Recuperar para reasignar' }).click();
  await expect(page.getByLabel('Plano sin asignar')).toHaveValue('new');
  await page.getByLabel('Planta de destino').selectOption('b');
  await expect(page.getByRole('button', { name: 'Publicar plano' })).toBeVisible();
});

test('manager navigates from a floor to the camera and its assigned officers', async ({ page }) => {
  await setup(page, 'ROLE_MANAGER');
  await page.route('**/api/cameras', r => r.fulfill({ json: [
    { id: 'C1', technicalReference: 'Entrada', status: 'ACTIVE', videoReference: 'entrada.mp4' },
  ] }));
  await page.route('**/api/floor-plans/old', r => r.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', floorId: 'a', enabled: true },
    cameras: [{ targetId: 'C1', x: 0.3, y: 0.5 }],
  } }));
  await page.route('**/api/floor-plans/old/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/users/field-officers', r => r.fulfill({ json: [
    { id: 'one', name: 'Ada', floorId: 'a' }, { id: 'two', name: 'Alex', floorId: null },
  ] }));
  await page.getByRole('link', { name: 'Plantas', exact: true }).click();
  await page.getByRole('link', { name: 'Ver plano' }).click();
  await page.getByRole('button', { name: 'Cámara Entrada', exact: true }).click();
  await expect(page.getByText('Vídeo: entrada.mp4')).toBeVisible();
  await page.getByRole('link', { name: 'Ver cámara' }).click();
  await expect(page.getByRole('heading', { name: 'Datos de cámara · Entrada' })).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: 'Ver efectivos' }).click();
  await expect(page.getByRole('button', { name: 'Baja 1' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Ada/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Alex/ })).toHaveCount(0);
});
