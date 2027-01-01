import { randomUUID } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { setTimeout as delay } from 'node:timers/promises';
import { expect } from '@playwright/test';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const click = (scope, name) => scope.getByRole('button', { name, exact: true }).click();

async function api(page, method, path, data, expected) {
  const request = page.request;
  const headers = {};
  if (method !== 'GET') {
    const csrf = await (await request.get('/api/auth/csrf')).json();
    headers[csrf.headerName] = csrf.token;
  }
  const options = path === '/plans' ? { multipart: data } : { data };
  const response = await request.fetch('/api' + path, { method, headers, ...options });
  if (expected) assert.ok(expected.includes(response.status()), path + ' ' + response.status());
  else assert.ok(response.ok(), path + ' ' + response.status());
  return response.ok() && response.headers()['content-type']?.includes('json') ? response.json() : null;
}

export async function runCycle(browser, password, token, clip, restart, mailpitUrl) {
  const baseURL = 'http://127.0.0.1:5193';
  async function waitForInvitation(recipient) {
    const query = encodeURIComponent('to:' + recipient);
    for (let attempt = 0; attempt < 120; attempt++) {
      const search = await fetch(mailpitUrl + '/api/v1/search?query=' + query);
      if (search.ok) {
        const result = await search.json();
        const message = result.messages?.[0];
        if (message) {
          const detail = await (await fetch(mailpitUrl + '/api/v1/message/' + message.ID)).json();
          const body = [detail.Text, detail.HTML].filter(Boolean).join('\n').replaceAll('&amp;', '&');
          const href = body.match(/href=["']([^"']+\/activate(?:#[^"']+)*)["']/i)?.[1];
          const text = body.match(/https?:\/\/[^\s<>"']+\/activate(?:#[^\s<>"']+)?/i)?.[0];
          const activationUrl = href ?? text;
          if (activationUrl) return activationUrl.replace(/[),.]+$/, '');
        }
      }
      await delay(250);
    }
    throw Error('No se recibió la invitación por correo para ' + recipient);
  }
  async function login(name, invitation) {
    const page = await browser.newPage({ baseURL });
    page.setDefaultTimeout(6000);
    if (invitation) {
      await page.goto('/activate' + new URL(invitation.activationUrl).hash);
      await page.locator('#password').fill(password);
      await click(page, 'Activar cuenta');
      await expect(page.getByText(/Tu cuenta está activa/)).toBeVisible();
    }
    await page.goto('/');
    await page.getByLabel('Correo electrónico').fill(name + '@example.test');
    await page.getByLabel('Contraseña').fill(password);
    await click(page, 'Entrar');
    await expect(page.getByRole('heading', { name: 'Mi sesión' })).toBeVisible();
    return page;
  }
  async function reboot(restartDatabase = false) {
    await Promise.all(browser.contexts().map(context => context.close()));
    await restart(cameraId, restartDatabase);
    admin = await login('admin');
  }
  let admin = await login('admin');
  const get = path => api(admin, 'GET', path);
  const post = (path, data) => api(admin, 'POST', path, data);
  const put = (path, data) => api(admin, 'PUT', path, data);
  const { id: cameraId } = await post('/cameras', { technicalReference: 'CAM-A', status: 'ACTIVE' });
  assert.equal((await put('/cameras/' + cameraId + '/video-source', { videoReference: 'patio.mp4' })).videoReference, 'patio.mp4');
  const plan = await post('/plans', { name: 'Plano', image: { name: 'test.png', mimeType: 'image/png', buffer: png } });
  await put('/plans/' + plan.id + '/activation');
  await put('/plans/' + plan.id + '/cameras/' + cameraId, { x: 0.5, y: 0.5 });
  console.log('Recinto');
  await reboot();
  async function enroll(name, role) {
    const invitation = await post('/users/preauthorizations', { name, email: name + '@example.test', role });
    const activationUrl = await waitForInvitation(name + '@example.test');
    const page = await login(name, { ...invitation, activationUrl });
    if (role === 'FIELD_OFFICER') await put('/users/' + invitation.userId + '/plan', { planId: plan.id });
    return { page, id: invitation.userId };
  }
  const { page: manager } = await enroll('gestor', 'MANAGER');
  const first = await enroll('ana', 'FIELD_OFFICER');
  const second = await enroll('luis', 'FIELD_OFFICER');
  console.log('Cuentas activadas');
  const navigate = (page, name) => page.getByRole('link', { name, exact: true }).click();
  async function navigatePlans(section) {
    await navigate(admin, 'Recinto');
    if (section) {
      await navigate(admin.getByRole('navigation', { name: 'Gestión de planos' }), section);
    }
  }
  async function archiveRow(label, expected) {
    await click(admin, 'Archivar ' + label);
    await click(admin.getByRole('dialog'), 'Confirmar archivo');
    await expect(admin.getByText(expected)).toBeVisible();
  }
  await navigatePlans();
  await click(admin, 'Cargar plano');
  const dialog = admin.getByRole('dialog');
  await dialog.getByLabel('Nombre del plano').fill('Mapa anexo');
  await expect(dialog.getByRole('button', { name: 'Cargar plano' })).toBeDisabled();
  await dialog.getByLabel(/Imagen PNG/).setInputFiles({ name: 'local.png', mimeType: 'image/png', buffer: png });
  await click(dialog, 'Cargar plano');
  await expect(admin.getByText('Plano cargado sin publicar.')).toBeVisible();
  const annex = (await get('/plans')).find(p => p.name === 'Mapa anexo');
  assert.equal(annex.enabled, false);
  await click(admin, 'Revisar y asignar plano');
  await expect(dialog.getByRole('combobox', { name: 'Plano', exact: true })).toHaveValue(annex.id);
  await click(dialog, 'Publicar plano');
  const annexPlan = admin.getByRole('listitem').filter({ hasText: 'Mapa anexo' });
  await expect(annexPlan).toContainText('Publicado');
  await manager.goto('/');
  await manager.getByLabel('Planos activos').selectOption(annex.id);
  await expect(manager.getByAltText('Mapa anexo')).toBeVisible();
  await navigate(manager, 'Efectivos');
  await manager.getByRole('button', { name: /^ana /i }).click();
  await expect(manager.getByText('Asignación actual: Plano')).toBeVisible();
  await manager.getByLabel('Nuevo plano').selectOption(annex.id);
  await click(manager, 'Cambiar plano');
  await expect(manager.getByText('Asignación actual: Mapa anexo')).toBeVisible();
  await annexPlan.getByRole('button').click();
  await click(admin, 'Desactivar plano');
  await click(admin, 'Activar plano');
  await click(admin, 'Desactivar plano');
  await archiveRow('plano Mapa anexo', /Reasigna a los efectivos/);
  await click(manager, 'Retirar plano');
  await expect(manager.getByText('Asignación actual: Sin plano')).toBeVisible();
  await archiveRow('plano Mapa anexo', 'Plano archivado.');
  await navigate(admin, 'Efectivos');
  await admin.getByRole('button', { name: /^ana /i }).click();
  await admin.getByLabel('Nuevo plano').selectOption(plan.id);
  await click(admin, 'Asignar plano');
  await expect(admin.getByText('Asignación actual: Plano')).toBeVisible();
  assert.equal((await get('/users/field-officers')).find(o => o.id === first.id).planId, plan.id);
  await navigatePlans();
  await click(admin, 'Plano Publicado');
  await click(admin, 'Editar posiciones');
  await click(admin, 'Nueva cámara');
  await admin.getByLabel('Referencia técnica').fill('CAM-B');
  await click(admin, 'Crear cámara');
  await click(admin, 'Desactivar cámara CAM-B');
  await click(admin, 'Activar cámara CAM-B');
  await click(admin, 'Desactivar cámara CAM-B');
  await expect(admin.getByText('Cámara desactivada.')).toBeVisible();
  await click(admin, 'Volver a planos');
  await click(admin, 'Desactivar plano');
  await expect(admin.getByText('Plano desactivado.')).toBeVisible();
  await navigatePlans('Cámaras');
  await admin.getByRole('listitem').getByRole('button', { name: /^CAM-B / }).click();
  await click(admin, 'Eliminar cámara CAM-B');
  await click(dialog, 'Confirmar eliminación');
  await expect(admin.getByText('Cámara eliminada.')).toBeVisible();
  await put('/plans/' + plan.id + '/activation');
  await post('/users/preauthorizations', { name: 'Temporal', email: 'temp@example.test', role: 'FIELD_OFFICER' });
  await navigate(admin, 'Usuarios');
  await admin.getByRole('listitem').getByRole('button', { name: /temp@example.test/ }).click();
  await archiveRow('usuario temp@example.test', 'Usuario archivado.');
  assert.ok(!(await get('/users')).some(u => u.email === 'temp@example.test'));
  assert.ok(!(await get('/cameras')).some(c => c.technicalReference === 'CAM-B'));
  assert.ok(!(await get('/plans')).some(p => p.name === 'Mapa anexo'));
  await api(manager, 'DELETE', '/plans/' + plan.id, undefined, [403]);
  await api(first.page, 'GET', '/plans?activeOnly=true', undefined, [403]);
  await api(first.page, 'GET', '/users/' + first.id + '/plan', undefined, [403]);
  await navigate(manager, 'Consola');
  await expect(manager.getByAltText('Plano', { exact: true })).toBeVisible();
  console.log('Planos, asignaciones, cámaras y permisos');

  async function send(path, data) {
    const response = await admin.request.post('/api/' + path, { headers: { Authorization: 'Bearer ' + token }, data });
    if (!response.ok()) assert.fail(path + ' ' + response.status() + ': ' + (await response.json()).detail);
    if (response.status() === 201 && path === 'detection-events') return response.json();
  }
  async function detect(capture = false) {
    const situationId = randomUUID();
    let sequence = 0;
    const event = (kind, extra) => send('detection-events', {
      eventId: randomUUID(), situationId, kind, sequence: ++sequence, cameraId,
      detectionType: 'SMOKE', priority: 'HIGH', detectedAt: new Date().toISOString(), ...extra,
    });
    const detectedAt = new Date().toISOString();
    const { alertId, eventId } = await event('INICIO', {
      detectedAt,
      ...(capture && { initialCapture: { mediaType: 'image/png', contentBase64: png.toString('base64') } }),
    });
    return { alertId, eventId, detectedAt, event, end: () => event('FIN_SEGUIMIENTO', { endReason: 'ABSENCE' }) };
  }
  const smoke = await detect(true);
  assert.ok(smoke.alertId);
  const delivery = await admin.request.put('/api/detection-events/' + smoke.eventId + '/evidence/SELECTED_CLIP', {
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'video/mp4' }, data: clip,
  });
  assert.equal(delivery.status(), 201);
  await smoke.end();
  await manager.bringToFront();
  await expect(manager.getByRole('button', { name: /Cámara CAM-A · 1 de 1/ })).toBeVisible({ timeout: 25000 });
  await expect(manager.getByRole('button', { name: /Notificaciones.*1 pendiente/ })).toBeVisible({ timeout: 25000 });
  await manager.getByRole('button', { name: /Notificaciones/ }).click();
  await click(manager.getByRole('dialog'), 'Marcar como leída');
  await expect(manager.getByRole('dialog').getByText('Leída')).toBeVisible();
  await click(manager.getByRole('dialog'), 'Cerrar');
  const pick = (page, id) => page.locator('#attention').getByRole('button').filter({ hasText: id.slice(0, 8) }).click();
  await pick(manager, smoke.alertId);
  await click(manager, 'Revisar alerta');
  const review = manager.locator('#review');
  await click(review, 'Ver evidencias');
  await click(review, 'Ver imagen');
  await expect(review.locator('img')).toBeVisible();
  const media = manager.waitForResponse(response => response.url().endsWith('/content') &&
    response.headers()['content-type'] === 'video/mp4');
  await click(review, 'Ver clip');
  assert.deepEqual(await (await media).body(), clip);
  if (await manager.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'))) {
    await expect.poll(() => review.locator('video').evaluate(video => video.videoWidth)).toBeGreaterThan(0);
    console.log('MP4 decodificado');
  } else console.log('MP4 verificado por contenido, navegador sin H.264');
  await click(review, 'Confirmar alerta');
  await click(review, 'Aplicar decisión');
  await expect(review.getByText('Ver incidencia creada')).toBeVisible();
  const cases = await get('/incidents');
  assert.equal(cases.length, 1);
  const id = cases[0].id;
  const path = '/incidents/' + id;
  assert.equal(cases[0].alertId, smoke.alertId);
  await pick(manager, id);
  await click(manager, 'Gestionar incidencia');
  const panel = manager.getByLabel('Gestión de incidencia');
  await click(panel, 'Activar intervención');
  await expect(manager.getByLabel('Detalle operativo')).toContainText('En curso');
  await expect(panel).toContainText('En curso');
  async function assign(officer, replace = false) {
    await panel.getByLabel('Efectivo responsable').selectOption(officer.id);
    await click(panel, replace ? 'Reasignar' : 'Asignar');
    if (replace) await click(panel, 'Confirmar cambio');
    await expect.poll(async () => (await get(path)).responsibleOfficerId).toBe(officer.id);
  }
  await assign(first);
  await api(second.page, 'GET', path, undefined, [403, 404]);
  console.log('Evidencias, notificación, intervención y permisos');
  async function resolution(page) {
    await page.reload();
    await pick(page, id);
    await click(page, 'Resolución de incidencia');
    return page.getByRole('region', { name: 'Resolución', exact: true });
  }
  async function submit(page) {
    const form = await resolution(page);
    await click(form, 'Solicitar resolución');
    await form.getByLabel('Descripción de la intervención').fill('Revisión del patio');
    await form.getByLabel('Motivo').fill('Sin riesgo');
    await click(form, 'Confirmar envío');
    await expect(form).toContainText('Solicitud pendiente');
  }
  await submit(first.page);
  await assign(second, true);
  const history = async () => (await get(path + '/history')).entries;
  const cancellations = async () => (await history()).filter(e => e.type === 'RESOLUTION_REQUEST_CANCELLED').length;
  assert.equal(await cancellations(), 1);
  await submit(second.page);
  await click(panel, 'Retirar asignación');
  await click(panel, 'Confirmar cambio');
  await expect(manager.getByLabel('Detalle operativo')).toContainText('Responsable: Sin asignar');
  await expect(panel).toContainText('Sin asignar');
  assert.equal(await cancellations(), 2);
  await assign(first);
  await submit(first.page);
  await navigate(admin, 'Usuarios');
  await admin.getByRole('listitem').getByRole('button', { name: /ana@example.test/ }).click();
  const account = admin.getByRole('region', { name: 'Detalle de usuario' });
  await account.getByLabel('Cuenta habilitada').uncheck();
  await click(account, 'Guardar cambios');
  await click(account, 'Confirmar desactivación');
  await expect(admin.getByText('Cuenta deshabilitada.')).toBeVisible();
  assert.equal((await get(path)).responsibleOfficerId, null);
  assert.equal(await cancellations(), 3);
  await click(first.page, 'Actualizar');
  await expect(first.page.getByText('Iniciar sesión')).toBeVisible();
  await expect(first.page.getByText(/La sesión ha caducado/)).toBeVisible();
  console.log('Cancelaciones y sesión revocada');
  await click(manager, 'Actualizar');
  await expect(manager.getByLabel('Detalle operativo')).toContainText('Responsable: Sin asignar');
  await expect(panel).toContainText('En curso · Sin asignar');
  await assign(second);
  await submit(second.page);
  const decision = await resolution(manager);
  await click(decision, 'Rechazar solicitud');
  await decision.getByLabel('Motivo').fill('Revisar salida');
  await click(decision, 'Confirmar rechazo');
  await expect(decision).toContainText('Solicitud rechazada');
  await submit(second.page);
  await click(decision, 'Actualizar solicitudes');
  await click(decision, 'Aprobar solicitud');
  await click(decision, 'Confirmar aprobación');
  await expect(manager.getByText(/resuelta. Informe humano pendiente/)).toBeVisible();
  await manager.getByRole('button', { name: /Informes pendientes/ }).click();
  await pick(manager, id);
  await manager.getByLabel('Contenido del informe').fill('Patio verificado');
  await click(manager, 'Completar informe');
  await click(manager, 'Confirmar informe');
  await expect(manager.getByText('Patio verificado')).toBeVisible();
  console.log('Rechazo, nueva solicitud, aprobación e informe');
  await admin.goto('/archivo');
  await click(admin, 'Filtros');
  await admin.getByLabel('Tipo de caso').selectOption('INCIDENT');
  await admin.getByLabel('Tipo de detección').fill('SMOKE');
  await admin.getByLabel('Estado', { exact: true }).selectOption('RESOLVED');
  await admin.getByLabel('Prioridad máxima').selectOption('HIGH');
  await click(admin, 'Aplicar filtros');
  await admin.getByRole('button', { name: /Revisar antes de archivar/ }).click();
  await admin.getByRole('button', { name: /Archivar caso/ }).click();
  await click(dialog, 'Confirmar archivo');
  await expect(admin.getByText('Caso archivado correctamente.')).toBeVisible();
  await expect(admin.getByText('Disponibles para archivar · 0')).toBeVisible();
  await expect(admin.getByText('Casos archivados · 1')).toBeVisible();
  const [stored] = await get('/cases/archived');
  assert.equal(stored.id, id);
  const boundary = encodeURIComponent(stored.detectedAt);
  assert.equal((await get('/cases/archived?from=' + boundary)).length, 1);
  assert.equal((await get('/cases/archived?to=' + boundary)).length, 0);
  for (const viewer of [manager, second.page]) {
    await api(viewer, 'GET', '/cases/archive-candidates', undefined, [403]);
    await viewer.goto('/archivo');
    await expect(viewer.getByText('Ver historial')).toBeVisible();
    await expect(viewer.getByText('Revisar antes de archivar')).toHaveCount(0);
  }
  console.log('Archivo, fechas y permisos');
  const loss = await detect();
  // Recovered events must predate the server-side interruption, even on a fast local run.
  const { detectedAt } = loss;
  await send('detection-communication/failures', { failureId: randomUUID(), cause: 'Prueba de desconexión' });
  await send('detection-communication/heartbeat');
  await loss.event('ACTUALIZACION', { recovered: true, detectedAt });
  await loss.event('FIN_SEGUIMIENTO', { recovered: true, detectedAt, endReason: 'ABSENCE' });
  const lossPath = '/alerts/' + loss.alertId;
  const events = (await get(lossPath + '/history')).entries;
  assert.ok(events.some(e => e.type === 'PERDIDA_DE_COMUNICACION'));
  assert.ok(events.some(e => e.type === 'ACTUALIZACION' && e.recovered));
  await manager.getByRole('link', { name: 'GIACPE' }).click();
  await pick(manager, loss.alertId);
  await click(manager, 'Revisar alerta');
  await click(review, 'Descartar alerta');
  await expect(review.getByText('Aplicar decisión')).toBeDisabled();
  await review.getByLabel(/Justificación/).fill('Prueba controlada');
  await click(review, 'Aplicar decisión');
  await expect(review.getByText('Alerta descartada.')).toBeVisible();
  assert.equal((await get(lossPath)).alert.status, 'DISCARDED');
  await admin.reload();
  await click(admin, 'Filtros');
  await admin.getByLabel('Tipo de caso').selectOption('ALERT');
  await click(admin, 'Aplicar filtros');
  await admin.getByRole('button', { name: /Revisar antes de archivar/ }).click();
  await admin.getByRole('button', { name: /Archivar caso/ }).click();
  await click(dialog, 'Confirmar archivo');
  await expect(admin.getByText('Caso archivado correctamente.')).toBeVisible();
  await expect(admin.getByText('Disponibles para archivar · 0')).toBeVisible();
  assert.equal((await get('/cases/archived?type=ALERT'))[0].id, loss.alertId);
  assert.deepEqual((await api(second.page, 'GET', '/cases/archived')).map(row => row.id), [id]);
  console.log('Interrupción, recuperación y descarte sin evidencia');

  const race = await detect();
  await race.end();
  const rival = await enroll('gestora', 'MANAGER');
  const confirmPath = '/alerts/' + race.alertId + '/confirmation';
  const results = await Promise.all([manager, rival.page].map(page =>
    api(page, 'POST', confirmPath, { justification: 'Verificación presencial' }, [201, 409])));
  assert.equal(results.filter(Boolean).length, 1);
  const exceptional = results.find(Boolean);
  assert.equal((await get('/incidents')).filter(item => item.alertId === race.alertId).length, 1);
  const closure = '/incidents/' + exceptional.id + '/exceptional-closure';
  await api(manager, 'POST', closure, { reason: 'Prueba' }, [403]);
  await admin.goto('/');
  await pick(admin, exceptional.id);
  await click(admin, 'Resolución de incidencia');
  await click(admin, 'Cierre excepcional');
  await expect(admin.getByText('Confirmar cierre')).toBeDisabled();
  await admin.getByLabel('Motivo', { exact: true }).fill('Prueba supervisada');
  await click(admin, 'Confirmar cierre');
  await expect(admin.getByText(/resuelta. Informe humano pendiente/)).toBeVisible();
  assert.equal((await get('/dashboard/summary')).pendingHumanReports, 1);
  assert.deepEqual(await get('/map/markers'), []);
  assert.deepEqual(await get('/dashboard/active-attention'), []);
  console.log('Concurrencia y cierre excepcional');
  await reboot(true);
  assert.ok((await get('/incidents?archived=true')).some(item => item.id === id));
  assert.ok((await get(path + '/history')).archivedAt);
  assert.equal((await get(path + '/report')).content, 'Patio verificado');
  assert.equal((await get('/incidents/' + exceptional.id)).status, 'RESOLVED');
  assert.equal((await get('/cameras'))[0].videoReference, 'patio.mp4');
  console.log('Persistencia tras reiniciar Spring y PostgreSQL');
  await put('/plans/' + plan.id + '/deactivation');
  await put('/cameras/' + cameraId + '/status', { status: 'INACTIVE' });
  await api(admin, 'DELETE', '/cameras/' + cameraId, undefined, [204]);
  const replacement = await post('/cameras', { technicalReference: 'CAM-A', status: 'ACTIVE' });
  assert.notEqual(replacement.id, cameraId);
  assert.equal((await get(path + '/history')).cameraId, cameraId);
  assert.equal((await get(path + '/report')).content, 'Patio verificado');
  assert.equal((await get(lossPath + '/history')).cameraId, cameraId);
  assert.equal((await get('/cameras')).find(camera => camera.id === replacement.id).technicalReference, 'CAM-A');
  console.log('Historial conservado tras eliminar y recrear la referencia técnica');
}
