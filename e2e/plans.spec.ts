import { expect, test, type Page } from './mockApi.ts';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const plan = { name: 'Nuevo', id: 'new', enabled: false };

async function setup(page: Page, role = 'ROLE_GLOBAL_ADMIN') {
  await page.route('**/api/notifications', r => r.fulfill({ json: [] }));
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'admin@example.test', roles: [role] } }));
  await page.route('**/api/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  let published = false;
  let uploaded = false;
  const old = { id: 'old', name: 'Anterior', enabled: true };
  await page.route('**/api/plans/new/activation', r => {
    expect(r.request().method()).toBe('PUT');
    expect(r.request().headers()['x-csrf']).toBe('test');
    expect(r.request().postData()).toBeNull();
    published = true;
    return r.fulfill({ json: { ...plan, enabled: true } });
  });
  await page.route('**/api/plans/old', r => r.fulfill({ json: { plan: old, cameras: [] } }));
  await page.route('**/api/plans/old/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/plans?archived=true', r => r.fulfill({ json: [] }));
  await page.route('**/api/plans', r => {
    if (r.request().method() === 'GET') {
      const current = { ...plan, enabled: published };
      return r.fulfill({ json: uploaded ? [old, current] : [current, old] });
    }
    uploaded = true;
    expect(r.request().headers()['x-csrf']).toBe('test');
    expect(r.request().headers()['content-type']).toContain('multipart/form-data');
    expect(r.request().postDataBuffer()?.toString()).toContain('name="image"; filename="plano.png"');
    return r.fulfill({ status: 201, json: plan });
  });
  await page.route('**/api/plans/new', r => r.fulfill({ json: {
    plan: { ...plan, enabled: published }, cameras: [{ targetId: 'C1', x: 0.3, y: 0.5 }],
  } }));
  await page.route('**/api/plans/new/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/cameras', r => r.fulfill({ json: [] }));
  await page.goto('/planos');
}

test('upload and first publication on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await setup(page);
  await page.getByRole('button', { name: 'Cargar plano' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await expect(dialog.getByText('Seleccionar archivo')).toBeVisible();
  const upload = dialog.getByRole('button', { name: 'Cargar plano' });
  await expect(upload).toBeDisabled();
  await page.getByLabel('Nombre del plano').fill('Nuevo');
  await expect(upload).toBeDisabled();
  await page.getByLabel(/Imagen PNG/).setInputFiles({ name: 'vacío.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  await expect(upload).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('vacío');
  await page.getByLabel(/Imagen PNG/).setInputFiles({ name: 'plano.png', mimeType: 'image/png', buffer: png });
  await expect(dialog.getByText('plano.png')).toBeVisible();
  await page.getByLabel('Nombre del plano').fill('   ');
  await expect(upload).toBeDisabled();
  await page.getByLabel('Nombre del plano').fill('Nuevo');
  await upload.click();
  await expect(page.getByText('Plano cargado sin publicar.')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByAltText('Nuevo')).toBeVisible();
  await page.getByText('Revisar y asignar plano').click();
  await expect(dialog.getByRole('combobox')).toHaveValue('new');
  await dialog.getByText('Publicar plano').click();
  await expect(page.getByText('Plano publicado.')).toBeVisible();
  await page.getByText('Volver a planos').click();
  await expect(page.getByRole('button', { name: 'Publicados 2' })).toBeVisible();
});

test('review reports activation conflicts and keeps both plans available', async ({ page }) => {
  await setup(page);
  await page.route('**/api/plans/new/activation', r => r.fulfill({ status: 409, json: {
    detail: 'A camera is already positioned on another enabled plan',
  } }));
  await page.getByText('Revisar y asignar plano').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Cámara C1/)).toBeVisible();
  await dialog.getByText('Publicar plano').click();
  await expect(dialog.getByRole('alert')).toContainText('otro plano activo');
  await dialog.getByRole('combobox').selectOption('old');
  await expect(dialog.getByText('Publicado')).toBeVisible();
  await expect(dialog.getByText('Publicar plano')).toHaveCount(0);
});

test('manager can preview plans without administration controls', async ({ page }) => {
  await setup(page, 'ROLE_MANAGER');
  await page.getByRole('button', { name: /Nuevo.*Sin publicar/ }).click();
  await expect(page.getByAltText('Nuevo')).toBeVisible();
  await expect(page.getByRole('button', { name: /Activar|Archivar|Cargar plano|Editar posiciones|Publicar/ })).toHaveCount(0);
});

test('review proposes a plan without assigning it automatically', async ({ page }) => {
  await setup(page, 'ROLE_MANAGER');
  await page.route('**/api/users/field-officers', r => r.fulfill({ json: [
    { id: 'one', name: 'Ada', planId: 'old' }, { id: 'two', name: 'Alex', planId: null },
  ] }));
  let changes = 0;
  await page.route('**/api/users/two/plan', r => {
    expect(r.request().postDataJSON()).toEqual({ planId: 'new' });
    changes++;
    return r.fulfill({ status: 204 });
  });
  await page.getByText('Revisar y asignar plano').click();
  await expect(page.getByRole('dialog').getByText('Publicar plano')).toHaveCount(0);
  await page.getByText('Asignar a un efectivo').click();
  await expect(page).toHaveURL(/asignaciones\?asignar=new$/);
  await page.getByRole('button', { name: /Alex/ }).click();
  await expect(page.getByLabel('Nuevo plano')).toHaveValue('new');
  await expect(page.getByLabel('Nuevo plano')).toContainText('Nuevo (sin publicar)');
  expect(changes).toBe(0);
  await page.getByRole('button', { name: 'Asignar plano' }).click();
  await expect(page.getByText('Asignación actual: Nuevo')).toBeVisible();
  await expect(page.getByText('Cambiar plano')).toBeDisabled();
  expect(changes).toBe(1);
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
  await page.route('**/api/plans/new/cameras/C1', r => {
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
  await page.route('**/api/plans/new/cameras/C1', route => {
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
  await page.route('**/api/plans/old', r => r.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', enabled: true }, cameras: [],
  } }));
  await page.route('**/api/plans/old/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/plans/old/cameras/C1', r => {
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

test('keeps unsaved coordinates after a conflict and reopens review independently', async ({ page }) => {
  await edit(page);
  await page.route('**/api/plans/new/cameras/C1', r => r.fulfill({ status: 409 }));
  await page.getByRole('combobox', { name: 'Cámara', exact: true }).selectOption({ label: 'Cámara Entrada' });
  await page.getByLabel('X horizontal').fill('52.5');
  await page.getByText('Guardar posición').click();
  await expect(page.getByText(/Conflicto de posición/)).toBeVisible();
  await expect(page.getByLabel('X horizontal')).toHaveValue('52.5');
  await page.getByText('Volver a planos').click();
  await page.getByText('Revisar y asignar plano').click();
  await page.getByRole('dialog').getByRole('combobox').selectOption('old');
  await page.keyboard.press('Escape');
  await openEditor(page);
  await page.getByText('Volver a planos').click();
  await page.getByText('Revisar y asignar plano').click();
  await expect(page.getByRole('dialog').getByRole('combobox')).toHaveValue('new');
});

test('recovers an archived plan with its positions', async ({ page }) => {
  await setup(page);
  await page.route('**/api/plans?archived=true', r => r.fulfill({ json: [plan] }));
  await page.route('**/api/plans/new/restoration', r => {
    expect(r.request().method()).toBe('PUT');
    return r.fulfill({ status: 204 });
  });
  await page.getByRole('button', { name: 'Actualizar datos' }).click();
  await page.getByRole('button', { name: /Archivados 1/ }).click();
  await page.getByRole('button', { name: 'Recuperar plano' }).click();
  await expect(page.getByText('Plano recuperado.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cámara C1', exact: true })).toBeVisible();
  await expect(page.getByText('Activar plano')).toBeVisible();
});

test('manager navigates from a plan to the camera and its assigned officers', async ({ page }) => {
  await setup(page, 'ROLE_MANAGER');
  await page.route('**/api/cameras', r => r.fulfill({ json: [
    { id: 'C1', technicalReference: 'Entrada', status: 'ACTIVE', videoReference: 'entrada.mp4' },
  ] }));
  await page.route('**/api/plans/old', r => r.fulfill({ json: {
    plan: { id: 'old', name: 'Anterior', enabled: true },
    cameras: [{ targetId: 'C1', x: 0.3, y: 0.5 }],
  } }));
  await page.route('**/api/plans/old/image', r => r.fulfill({ body: png, contentType: 'image/png' }));
  await page.route('**/api/users/field-officers', r => r.fulfill({ json: [
    { id: 'one', name: 'Ada', planId: 'old' }, { id: 'two', name: 'Alex', planId: null },
  ] }));
  await page.getByRole('button', { name: /Anterior.*Publicado/ }).click();
  await page.getByText('Actualizar datos').click();
  await page.getByRole('button', { name: 'Cámara Entrada', exact: true }).click();
  await expect(page.getByText('Vídeo: entrada.mp4')).toBeVisible();
  await page.getByRole('link', { name: 'Ver cámara' }).click();
  await expect(page.getByRole('heading', { name: 'Datos de cámara · Entrada' })).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: 'Ver efectivos' }).click();
  await expect(page.getByRole('button', { name: 'Anterior 1' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Ada/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Alex/ })).toHaveCount(0);
});
