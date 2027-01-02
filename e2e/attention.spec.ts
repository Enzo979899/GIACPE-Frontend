/// <reference lib="dom" />
import { test, expect, type Page } from './mockApi.ts';

const location = { cameraId: 'c', detectedAt: '2026-01-10T12:00:00Z' };
const alert = { ...location, id: 'alert001', type: 'ALERT', status: 'PENDING', maxPriority: 'HIGH' };
const incident = { ...location, id: 'case0001', type: 'INCIDENT', status: 'OPEN', maxPriority: 'LOW' };
const list = '**/api/dashboard/active-attention';
const summary = '**/api/dashboard/summary';
const markers = '**/api/map/markers';

async function session(page: Page, role: string) {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { email: 'user@example.test', roles: [role] } }));
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/notifications', route => route.fulfill({ json: [] }));
  await session(page, 'ROLE_MANAGER');
  await page.route(list, route => route.fulfill({ json: [alert, incident] }));
  await page.route(summary, route => route.fulfill({ json: {
    pendingAlerts: 1, activeIncidents: 1, pendingHumanReports: 1,
    pendingReports: [{ ...location, incidentId: incident.id, alertId: alert.id }],
  } }));
  await page.route(markers, route => route.fulfill({ json: [
    { cameraId: 'c', total: 2, maxPriority: 'HIGH', members: [alert, incident] },
  ] }));
  await page.route('**/api/cameras', route => route.fulfill({ json: [{ id: 'c', technicalReference: 'CAM01' }] }));
  await page.route('**/api/plans', route => route.fulfill({ json: [{ id: 'z', name: 'Acceso', enabled: false }] }));
  await page.route('**/api/plans?activeOnly=true', route => route.fulfill({ json: [] }));
});

test('filters preserve global counts and reports open without a plan', async ({ page }) => {
  await page.route('**/api/incidents/case0001/report', r => r.fulfill({ json: pendingReport }));
  await session(page, 'ROLE_GLOBAL_ADMIN');
  await page.goto('/');
  const panel = page.locator('#attention');
  await expect(panel.getByRole('listitem').first()).toContainText('alert001');
  await page.getByRole('button', { name: /Prioridad alta/ }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(1);
  await expect(panel.getByLabel('Tipo')).toBeHidden();
  await panel.getByText('Filtros', { exact: true }).click();
  await panel.getByLabel('Tipo').selectOption('INCIDENT');
  await expect(panel.getByText(/Sin resultados/)).toBeVisible();
  await expect(panel.getByLabel('Estado').getByText('Pendiente')).toHaveCount(0);
  await panel.getByText('Limpiar filtros').click();
  await panel.getByLabel('Desde').fill('2026-01-11T00:00');
  await panel.getByLabel('Hasta').fill('2026-01-10T00:00');
  await expect(panel.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: /Informes pendientes/ }).click();
  await panel.getByRole('button', { name: /Informe ·/ }).click();
  await page.locator('#human-report').getByText('Incidencia · case0001').click();
  await expect(page.locator('#human-report')).toContainText('Alerta: alert001');
  await expect(page.getByText('Sin planos publicados.')).toBeHidden();
  await page.getByText('Volver a informes').click();
  await expect(panel.getByRole('button', { name: /Informe ·/ })).toBeFocused();
  await page.getByText('Volver a la actividad').click();
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(page.getByText('Sin planos publicados.')).toBeVisible();
});

test('officer uses only the scoped list on a narrow screen', async ({ page }) => {
  await session(page, 'ROLE_FIELD_OFFICER');
  await page.route(list, route => route.fulfill({ json: [incident] }));
  const restricted: string[] = [];
  page.on('request', r => {
    if (/api\/(dashboard\/summary|map|cameras|plans)/.test(r.url())) restricted.push(r.url());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: /case0001/ }).click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('Abierta');
  expect(await page.locator('html').evaluate(e => e.scrollWidth)).toBe(320);
  await expect(page.getByText('Gestionar incidencia')).toHaveCount(0);
  expect(restricted).toEqual([]);
});

test('locates the selected camera, shows totals and retains the image on refresh', async ({ page }) => {
  await page.route('**/api/incidents/**', route => route.fulfill({ status: 404 }));
  const image = await page.screenshot();
  let images = 0;
  await page.route('**/api/plans?activeOnly=true', route => route.fulfill({ json: ['1','2'].map(id =>
    ({ id, enabled: true, name: 'Plano ' + id })) }));
  await page.route('**/api/plans/*', route => {
    const id = route.request().url().slice(-1);
    return route.fulfill({ json: {
      plan: { id, enabled: true, name: 'Plano ' + id },
      cameras: id === '2' ? [{ targetId: 'c', x: 0.5, y: 0.5 }] : [],
    } });
  });
  await page.route('**/api/plans/*/image', route => {
    images++;
    return route.fulfill({ body: image, contentType: 'image/png' });
  });
  await page.goto('/');
  await expect(page.getByAltText('Plano 1')).toBeVisible();
  await page.getByRole('button', { name: /Alertas pendientes/ }).click();
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).press('Enter');
  await expect(page.getByAltText('Plano 1')).toBeHidden();
  await page.getByText('Ver en plano').click();
  const marker = page.getByRole('button', { name: /Cámara CAM01 · 1 de 2/ });
  await expect(marker).toHaveAttribute('aria-pressed', 'true');
  await marker.click();
  await expect(page.getByText('Actividad de la cámara (2)')).toBeFocused();
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  expect(images).toBe(2);
  const plan = page.locator('#area');
  await expect(plan.getByText('Fuera del filtro')).toHaveCount(1);
  const cameraAlert = plan.getByRole('button', { name: /Alerta · alert001.*Alta.*Pendiente/ });
  await cameraAlert.press('Enter');
  await expect(page.getByLabel('Detalle operativo')).toContainText('alert001');
  await page.getByText('Volver a la cámara').click();
  await expect(cameraAlert).toBeFocused();
  await plan.getByRole('button', { name: /Incidencia · case0001.*Baja.*Abierta/ }).click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('case0001');
  await page.route(list, route => route.fulfill({ json: [incident] }));
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.locator('.plan-grid button')).toHaveAttribute('aria-label', /Cámara CAM01 · 0 de 1 · Prioridad Baja/);
  await page.getByText('Volver a la cámara').click();
  await expect(plan.getByText('Actividad de la cámara (1)')).toBeVisible();
  await plan.getByRole('button', { name: /case0001/ }).click();
  await page.route(list, route => route.fulfill({ json: [alert, incident] }));
  await page.route(markers, route => route.fulfill({ status: 403 }));
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(plan.getByText('Acceso denegado.')).toBeVisible();
  await expect(page.getByLabel('Detalle operativo')).toHaveCount(0);
  await expect(plan.getByRole('button', { name: /case0001/ })).toHaveCount(0);

  const panel = page.locator('#attention');
  await panel.getByRole('button', { name: 'Quitar filtro: Alerta' }).click();
  await expect(panel.getByRole('button', { name: 'Filtros' })).toBeFocused();
  await panel.getByRole('button', { name: /alert001/ }).click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('alert001');
  await page.getByText('Volver al listado').click();
  await page.getByLabel('Planos activos').selectOption('1');
  await expect(page.getByAltText('Plano 1')).toBeVisible();
  await panel.getByRole('button', { name: /case0001/ }).click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('case0001');
  await page.getByText('Ver en plano').click();
  await expect(page.getByAltText('Plano 2')).toBeVisible();
  await page.getByText('Volver al caso', { exact: false }).click();
  await expect(page.getByText('Ver en plano')).toBeFocused();
  await expect(page.getByLabel('Detalle operativo')).toContainText('case0001');
});

test('partial failures retain stale data until recovery and clear resolved details', async ({ page }) => {
  await page.route(summary, r => r.fulfill({ status: 403 }));
  await page.route(markers, r => r.fulfill({ status: 500 }));
  await page.goto('/');
  await expect(page.getByText('Resumen: Acceso denegado.')).toBeVisible();
  await expect(page.getByText(/Marcadores: No se pudo/)).toBeVisible();
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).click();
  await page.route(list, r => r.fulfill({ status: 500 }));
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Atención activa: Datos desactualizados.')).toBeVisible();
  await expect(page.getByLabel('Detalle operativo')).toContainText('alert001');
  await page.route(list, r => r.fulfill({ json: [] }));
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Sin actividad pendiente.')).toBeVisible();
  await expect(page.getByLabel('Detalle operativo')).toHaveCount(0);
});

test('automatic refresh keeps filters and expires the session on 401', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: /Alertas pendientes/ }).click();
  await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  await page.route(list, r => r.fulfill({ json: [incident] }));
  await page.clock.fastForward(16000);
  await expect(page.getByText(/Sin resultados/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  await page.route(list, r => r.fulfill({ status: 401 }));
  await page.clock.fastForward(16000);
  await expect(page.getByText(/La sesión ha caducado/)).toBeVisible();
});

for (const action of ['confirmation', 'confirmation without evidence', 'discard', 'conflict']) {
  test('alert review: ' + action, async ({ page }) => {
    const confirm = action.startsWith('confirmation');
    const record = { ...alert, detectionType: 'Caída', evidenceAvailable: action === 'confirmation' };
    let calls = 0;
    await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
    await page.route('**/api/alerts', route => route.fulfill({ json: calls ? [] : [record] }));
    await page.route('**/api/alerts?archived=true', route => route.fulfill({ json: [record] }));
    await page.route('**/api/alerts/alert001', route => route.fulfill({ json: {
      alert: record, history: calls ? [{ occurredAt: location.detectedAt, description: 'Decisión registrada' }] : [],
    } }));
    await page.route('**/api/alerts/alert001/*', route => {
      const request = route.request();
      calls++;
      expect(request.method()).toBe('POST');
      expect(request.headers()['x-csrf']).toBe('test');
      expect(request.postDataJSON().justification).toBe(record.evidenceAvailable ? null : 'Verificado');
      expect(request.url()).toContain('/alert001/' + (confirm ? 'confirmation' : 'discard'));
      record.status = confirm ? 'CONFIRMED' : 'DISCARDED';
      return route.fulfill(confirm ? { status: 201, json: { ...incident, alertId: record.id } }
        : { status: action === 'conflict' ? 409 : 204 });
    });
    await page.goto('/');
    await page.getByText('Revisión de alertas', { exact: true }).click();
    const panel = page.locator('#review');
    await panel.getByRole('button', { name: /Caída/ }).click();
    await panel.getByText(confirm ? 'Confirmar alerta' : 'Descartar alerta').click();
    const apply = panel.getByText('Aplicar decisión');
    if (!record.evidenceAvailable) {
      await expect(apply).toBeDisabled();
      await panel.getByLabel(/Justificación/).fill(' Verificado ');
    }
    await apply.click();
    await panel.getByText('Evolución (1)').click();
    await expect(panel.getByText(/Decisión registrada/)).toBeVisible();
    await expect(panel.getByText('No hay alertas pendientes.')).toBeVisible();
    expect(calls).toBe(1);
    if (confirm) {
      await panel.getByText('Ver incidencia creada').click();
      await expect(panel.getByText(/case0001/)).toBeVisible();
    } else {
      if (action === 'conflict') await expect(panel.getByText(/Otro operador/)).toBeVisible();
      await panel.getByText('Archivadas', { exact: true }).click();
      await panel.getByRole('button', { name: /Descartada/ }).click();
      await panel.getByText('Evolución (1)').click();
      await expect(panel.getByText(/Decisión registrada/)).toBeVisible();
      await expect(panel.getByLabel(/Justificación/)).toHaveCount(0);
    }
  });
}

test('reopening the active alert leaves the archive and restores the requested detail', async ({ page }) => {
  const record = { ...alert, detectionType: 'Caída', evidenceAvailable: true };
  await page.route('**/api/alerts', route => route.fulfill({ json: [record] }));
  await page.route('**/api/alerts?archived=true', route => route.fulfill({ json: [] }));
  await page.route('**/api/alerts/alert001', route => route.fulfill({ json: { alert: record, history: [] } }));
  await page.goto('/');
  await page.getByText('Revisión de alertas', { exact: true }).click();
  await page.getByText('Archivadas', { exact: true }).click();
  await expect(page.getByText('No hay alertas archivadas.')).toBeVisible();
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).click();
  const open = page.getByText('Revisar alerta', { exact: true });
  await open.click();
  await expect(page.getByText('Archivadas', { exact: true })).toBeHidden();
  await expect(page.locator('#review').getByText('Confirmar alerta')).toBeVisible();
  await page.getByText('Volver al detalle').click();
  await expect(open).toBeFocused();
});

const submission = { type: 'RESOLUTION_REQUEST_SUBMITTED',
  details: { resolutionRequestId: 'r1', description: 'Intervención', reason: 'Alta' } };

test.describe('incident management', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
    await page.route('**/api/users/field-officers', route => route.fulfill({ json: [
      { id: 'one', name: 'Ana', planId: 'z' }, { id: 'two', name: 'Luis', planId: null },
    ] }));
  });

  async function openIncident(page: Page) {
    await page.goto('/');
    await page.locator('#attention').getByRole('button', { name: /case0001/ }).click();
    await page.getByText('Gestionar incidencia').click();
    return page.getByLabel('Gestión de incidencia');
  }

  test('central activates, assigns, replaces and removes the officer', async ({ page }) => {
    const data = { ...incident, alertId: alert.id, responsibleOfficerId: null as string | null };
    const methods: string[] = [];
    await page.route(list, route => route.fulfill({ json: [data] }));
    await page.route('**/api/incidents/case0001', route => route.fulfill({ json: data }));
    await page.route('**/api/incidents/case0001/*', route => {
      const request = route.request();
      expect(request.headers()['x-csrf']).toBe('test');
      methods.push(request.method() + ' ' + request.url().split('/').pop());
      if (request.url().endsWith('/activation')) data.status = 'IN_PROGRESS';
      else data.responsibleOfficerId = request.method() === 'DELETE' ? null : request.postDataJSON().officerId;
      return route.fulfill({ json: data });
    });
    const panel = await openIncident(page);
    const detail = page.getByLabel('Detalle operativo');
    await panel.getByText('Activar intervención').click();
    await expect(detail).toContainText('En curso');
    await expect(panel).toContainText('En curso');
    await expect(panel.getByText('Asignar', { exact: true })).toBeDisabled();
    await expect(panel.getByLabel('Efectivo responsable')).toContainText('Ana · Acceso');
    await expect(panel.getByLabel('Efectivo responsable')).toContainText('Luis · Sin plano');
    await panel.getByLabel('Efectivo responsable').selectOption('one');
    await panel.getByText('Asignar', { exact: true }).click();
    await expect(detail).toContainText('Responsable: one');
    await expect(panel).toContainText('En curso · Ana');
    await panel.getByLabel('Efectivo responsable').selectOption('two');
    await panel.getByText('Reasignar', { exact: true }).click();
    await expect(panel).toContainText('solicitud de resolución pendiente');
    await panel.getByText('Confirmar cambio').click();
    await expect(detail).toContainText('Responsable: two');
    await expect(panel).toContainText('En curso · Luis');
    await panel.getByText('Retirar asignación').click();
    await panel.getByRole('button', { name: 'Cancelar' }).click();
    await panel.getByText('Retirar asignación').click();
    await panel.getByText('Confirmar cambio').click();
    await expect(panel).toContainText('En curso · Sin asignar');
    await expect(page.getByLabel('Detalle operativo')).toContainText('Responsable: Sin asignar');
    expect(methods).toEqual(['POST activation', 'POST assignment', 'PUT assignment', 'DELETE assignment']);
  });

  test('external removal invalidates an open confirmation and pending request', async ({ page }) => {
    const data = { ...incident, status: 'IN_PROGRESS', alertId: alert.id, responsibleOfficerId: 'one' as string | null };
    await page.route(list, route => route.fulfill({ json: [data] }));
    await page.route('**/api/incidents/case0001', route => route.fulfill({ json: data }));
    await page.route(historyUrl, route => route.fulfill({ json: {
      entries: data.responsibleOfficerId ? [submission] : [],
    } }));
    const panel = await openIncident(page);
    await panel.getByText('Retirar asignación').click();
    data.responsibleOfficerId = null;
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await expect(panel).toContainText('En curso · Sin asignar');
    await expect(panel.getByText('Confirmar cambio')).toHaveCount(0);
    await page.getByText('Resolución de incidencia').click();
    await expect(panel).toBeHidden();
    await expect(page.getByText('Sin solicitudes pendientes.')).toBeVisible();
  });

  test('a conflict reloads the assignment without repeating the command', async ({ page }) => {
    let owner: string | null = null;
    await page.route('**/api/incidents/case0001', route => route.fulfill({
      json: { ...incident, alertId: alert.id, responsibleOfficerId: owner },
    }));
    await page.route('**/api/incidents/case0001/assignment', route => {
      owner = 'two';
      return route.fulfill({ status: 409 });
    });
    const panel = await openIncident(page);
    await panel.getByLabel('Efectivo responsable').selectOption('one');
    await panel.getByText('Asignar', { exact: true }).click();
    await expect(panel.getByRole('alert')).toContainText('han cambiado');
    await expect(panel).toContainText('Abierta · Luis');
  });
});

const historyUrl = '**/api/incidents/case0001/history';
const occurredAt = '2026-01-10T12:06:00Z';
const activation = { source: 'AUDIT', type: 'INCIDENT_ACTIVATED', occurredAt, details: {} };

test('assigned officer sees recovered detections and operations in server order on mobile', async ({ page }) => {
  await session(page, 'ROLE_FIELD_OFFICER');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route(list, route => route.fulfill({ json: [incident] }));
  await page.route(historyUrl, route => route.fulfill({ json: { entries: [
    { source: 'DETECTION', type: 'INICIO', detectedAt: location.detectedAt, receivedAt: occurredAt,
      occurredAt, recovered: true, details: { detectionType: 'Caída' } },
    activation,
  ] } }));
  await page.goto('/');
  await page.getByRole('button', { name: /case0001/ }).click();
  await page.getByText('Ver seguimiento').click();
  const events = page.getByLabel('Seguimiento de incidencia').getByRole('listitem');
  await expect(events).toHaveText([/Evento recuperado.*Detección:.*Recepción:.*Caída/, /Operación.*Intervención activada/]);
  await expect(events.first().locator('time').first()).toHaveAttribute('datetime', location.detectedAt);
  await expect(events.first().locator('time').last()).toHaveAttribute('datetime', occurredAt);
  await expect(page.getByText('Gestionar incidencia')).toHaveCount(0);
  expect(await page.locator('html').evaluate(e => e.scrollWidth)).toBe(320);
});

test('tracking retries independently and refreshes after activation', async ({ page }) => {
  let active = false;
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { headerName: "X-CSRF", token: "test" } }));
  await page.route("**/api/users/field-officers", route => route.fulfill({ json: [] }));
  const data = { ...incident, alertId: alert.id };
  await page.route('**/api/incidents/case0001', route => route.fulfill({ json: data }));
  await page.route('**/api/incidents/case0001/activation', route => {
    active = true;
    return route.fulfill({ json: { ...data, status: 'IN_PROGRESS' } });
  });
  await page.route(historyUrl, route => route.fulfill({ json: { entries: active ? [activation] : [] } }));
  await page.route(historyUrl, route => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto('/');
  await page.locator('#attention').getByRole('button', { name: /case0001/ }).click();
  await page.getByText('Ver seguimiento').click();
  await page.getByText('Reintentar seguimiento').click();
  await expect(page.getByText('Sin eventos registrados.')).toBeVisible();
  await page.getByText('Gestionar incidencia').click();
  await page.getByText('Activar intervención').click();
  await expect(page.getByLabel('Seguimiento de incidencia')).toContainText('Intervención activada');
});

test.describe('incident resolution', () => {
  const active = { ...incident, status: 'IN_PROGRESS', responsibleOfficerId: 'one', alertId: alert.id };

  async function open(page: Page) {
    await page.route(list, route => route.fulfill({ json: [active] }));
    await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
    await page.goto('/');
    await page.locator('#attention').getByRole('button', { name: /case0001/ }).click();
    await page.getByText('Resolución de incidencia').click();
    return page.getByRole('region', { name: 'Resolución', exact: true });
  }

  test('officer resubmits after rejection and cannot duplicate the pending request', async ({ page }) => {
    await session(page, 'ROLE_FIELD_OFFICER');
    await page.setViewportSize({ width: 320, height: 640 });
    const entries = [submission, { ...submission, type: 'RESOLUTION_REQUEST_REJECTED' }];
    await page.route(historyUrl, r => r.fulfill({ json: { entries } }));
    await page.route('**/api/incidents/case0001/resolution-requests', r => {
      expect(r.request().postDataJSON()).toEqual({ description: 'Intervención', reason: 'Alta' });
      entries.push(submission);
      return r.fulfill({ status: 201, json: submission.details });
    });
    const panel = await open(page);
    await panel.getByText('Solicitar resolución').click();
    await panel.getByLabel('Descripción de la intervención').fill('Intervención');
    await expect(panel.getByText('Confirmar envío')).toBeDisabled();
    await panel.getByLabel('Motivo').fill(' Alta ');
    await panel.getByText('Confirmar envío').click();
    await expect(panel).toContainText('Solicitud pendiente');
    await expect(panel.getByText(/Solicitar resolución|Aprobar solicitud|Cierre excepcional/)).toHaveCount(0);
  });

  for (const [label, confirm, path] of [
    ['Aprobar solicitud', 'Confirmar aprobación', 'resolution-requests/r1/approval'],
    ['Rechazar solicitud', 'Confirmar rechazo', 'resolution-requests/r1/rejection'],
    ['Cierre excepcional', 'Confirmar cierre', 'exceptional-closure'],
  ]) test(label, async ({ page }) => {
    let done = false;
    await page.route(historyUrl, r => r.fulfill({ json: { entries: done ? [] : [submission] } }));
    await page.route('**/api/incidents/case0001/' + path, r => {
      expect(r.request().method()).toBe('POST');
      expect(r.request().headers()['x-csrf']).toBe('test');
      if (!path.endsWith('approval')) expect(r.request().postDataJSON()).toEqual({ reason: 'Justificación' });
      done = true;
      return r.fulfill({ status: 204 });
    });
    const panel = await open(page);
    await panel.getByText(label).click();
    if (!path.endsWith('approval')) {
      await panel.getByLabel('Motivo').fill('   ');
      await expect(panel.getByText(confirm)).toBeDisabled();
      await panel.getByLabel('Motivo').fill('Justificación');
    }
    await panel.getByText(confirm).click();
    if (path.endsWith('rejection')) await expect(panel).toContainText('Sin solicitudes pendientes');
    else {
      await expect(page.getByText(/resuelta. Informe humano pendiente/)).toBeVisible();
      await page.route('**/api/incidents/case0001/report', r => r.fulfill({ json: pendingReport }));
      await page.getByText('Redactar informe').click();
      await expect(page.getByLabel('Contenido del informe')).toBeVisible();
      await expect(page.getByText('Redactar informe')).toBeHidden();
    }
  });

  test('failed submission preserves the draft for retry', async ({ page }) => {
    await session(page, 'ROLE_FIELD_OFFICER');
    await page.route(historyUrl, r => r.fulfill({ json: { entries: [] } }));
    await page.route('**/api/incidents/case0001/resolution-requests', r => r.fulfill({ status: 503 }));
    const panel = await open(page);
    await panel.getByText('Solicitar resolución').click();
    await panel.getByLabel('Descripción de la intervención').fill('Atención');
    await panel.getByLabel('Motivo').fill('Alta');
    await panel.getByText('Confirmar envío').click();
    await expect(panel.getByRole('alert')).toBeVisible();
    await expect(panel.getByLabel('Descripción de la intervención')).toHaveValue('Atención');
    await expect(panel.getByLabel('Motivo')).toHaveValue('Alta');
  });

  test('denied exceptional closure keeps the request pending', async ({ page }) => {
    await page.route(historyUrl, r => r.fulfill({ json: { entries: [submission] } }));
    await page.route('**/api/incidents/case0001/exceptional-closure', r => r.fulfill({ status: 403 }));
    const panel = await open(page);
    await panel.getByText('Cierre excepcional').click();
    await panel.getByLabel('Motivo').fill('Justificación');
    await panel.getByText('Confirmar cierre').click();
    await expect(panel.getByRole('alert')).toContainText('No tienes permiso');
    await expect(panel).toContainText('Solicitud pendiente');
  });

  for (const change of ['Reasignar', 'Retirar asignación']) test(change + ' refreshes requests', async ({ page }) => {
    const entries = [submission];
    await page.route(historyUrl, r => r.fulfill({ json: { entries } }));
    await page.route('**/api/incidents/case0001', r => r.fulfill({ json: active }));
    await page.route('**/api/users/field-officers', r => r.fulfill({ json: [{ id: 'two', name: 'Luis' }] }));
    await page.route('**/api/incidents/case0001/assignment', r => {
      entries.push({ ...submission, type: 'RESOLUTION_REQUEST_CANCELLED' });
      return r.fulfill({ json: { ...active, responsibleOfficerId: change === 'Reasignar' ? 'two' : null } });
    });
    const panel = await open(page);
    await expect(panel).toContainText('Solicitud pendiente');
    await page.getByText('Gestionar incidencia').click();
    if (change === 'Reasignar') await page.getByLabel('Efectivo responsable').selectOption('two');
    await page.getByText(change, { exact: true }).click();
    await page.getByText('Confirmar cambio').click();
    await page.getByText('Resolución de incidencia').click();
    await expect(panel).toContainText('Sin solicitudes pendientes');
  });
});

const capture = {
  id: 'image', type: 'INITIAL_CAPTURE', capturedAt: location.detectedAt,
  contentUrl: '/api/alerts/alert001/evidence/image/content', suppressedAt: null,
};
const evidence = '**/api/incidents/case0001/evidence';

async function openEvidence(page: Page) {
  await page.goto('/');
  await page.locator('#attention').getByRole('button', { name: /case0001/ }).click();
  await page.getByText('Ver evidencias').click();
}

test('alert review opens a capture and leaves unavailable entries read-only', async ({ page }) => {
  const record = { ...alert, detectionType: 'Caída', evidenceAvailable: true };
  const image = await page.screenshot();
  await page.route('**/api/alerts', route => route.fulfill({ json: [record] }));
  await page.route('**/api/alerts/alert001', route => route.fulfill({ json: { alert: record, history: [] } }));
  await page.route('**/api/alerts/alert001/evidence', route => route.fulfill({ json: [
    capture, { ...capture, id: '2', contentUrl: null, type: 'UPDATE_CAPTURE' },
    { ...capture, id: '3', suppressedAt: location.detectedAt, contentUrl: null },
  ] }));
  await page.route('**' + capture.contentUrl, route => route.fulfill({ body: image, contentType: 'image/png' }));
  await page.goto('/');
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).click();
  await page.getByText('Revisar alerta', { exact: true }).click();
  await page.getByText('Ver evidencias').click();
  await expect(page.getByText('Contenido no disponible')).toBeVisible();
  await expect(page.getByText('Evidencia retirada')).toBeVisible();
  await page.getByText('Ver imagen').click();
  await expect(page.getByAltText('Captura inicial')).toBeVisible();
  await page.getByText('Ocultar evidencias').click();
  await expect(page.getByAltText('Captura inicial')).toHaveCount(0);
});

test('global admin removes alert evidence with a reason, validates and refreshes the list', async ({ page }) => {
  await session(page, 'ROLE_GLOBAL_ADMIN');
  const record = { ...alert, detectionType: 'CaÃ­da', evidenceAvailable: true };
  let remaining = [capture];
  await page.route('**/api/alerts', route => route.fulfill({ json: [record] }));
  await page.route('**/api/alerts/alert001', route => route.fulfill({ json: { alert: record, history: [] } }));
  await page.route('**/api/alerts/alert001/evidence', route => route.fulfill({ json: remaining }));
  await page.route('**/api/alerts/alert001/evidence/image/suppression', route => {
    expect(route.request().method()).toBe('POST');
    remaining = [];
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.goto('/');
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).click();
  await page.getByText('Revisar alerta', { exact: true }).click();
  await page.getByText('Ver evidencias').click();

  const suppression = page.waitForRequest(request => request.url().endsWith('/suppression'));
  await page.getByRole('button', { name: /Retirar captura inicial/ }).click();
  await page.getByRole('button', { name: 'Confirmar retirada' }).click();
  await expect(page.getByText('El motivo es obligatorio.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: /Retirar captura inicial/ }).click();
  await page.getByLabel('Motivo de la retirada').fill('Evidencia no pertinente');
  remaining = [];
  await page.getByRole('button', { name: 'Confirmar retirada' }).click();
  expect((await suppression).method()).toBe('POST');
  expect((await suppression).postDataJSON()).toEqual({ reason: 'Evidencia no pertinente' });
  await page.getByText('Ver evidencias').click();
  await expect(page.getByText('No hay evidencias registradas.')).toBeVisible();
});

test('alert evidence removal keeps the modal open for correction after a validation error', async ({ page }) => {
  await session(page, 'ROLE_GLOBAL_ADMIN');
  const record = { ...alert, detectionType: 'CaÃ­da', evidenceAvailable: true };
  let responseStatus = 400;
  let remaining = [capture];
  await page.route('**/api/alerts', route => route.fulfill({ json: [record] }));
  await page.route('**/api/alerts/alert001', route => route.fulfill({ json: { alert: record, history: [] } }));
  await page.route('**/api/alerts/alert001/evidence', route => route.fulfill({ json: remaining }));
  await page.route('**/api/alerts/alert001/evidence/image/suppression', route => {
    expect(route.request().method()).toBe('POST');
    if (responseStatus !== 204) return route.fulfill({ status: responseStatus });
    remaining = [];
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.goto('/');
  await page.locator('#attention').getByRole('button', { name: /alert001/ }).click();
  await page.getByText('Revisar alerta', { exact: true }).click();
  await page.getByText('Ver evidencias').click();
  await page.getByRole('button', { name: /Retirar captura inicial/ }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motivo de la retirada').fill('Motivo original');
  await dialog.getByRole('button', { name: 'Confirmar retirada' }).click();
  await expect(dialog.getByRole('alert')).toContainText('El motivo no es');
  await expect(dialog.getByLabel('Motivo de la retirada')).toHaveValue('Motivo original');
  await expect(page.getByLabel('Evidencias multimedia').getByRole('alert')).toHaveCount(0);

  responseStatus = 204;
  await dialog.getByLabel('Motivo de la retirada').fill('Motivo corregido');
  await dialog.getByRole('button', { name: 'Confirmar retirada' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByText('Ver evidencias').click();
  await expect(page.getByText('No hay evidencias registradas.')).toBeVisible();
});

for (const [status, message] of [[403, 'No tienes permiso'], [404, 'disponible'], [500, 'No se pudo retirar']] as const) {
  test(`alert evidence removal displays HTTP ${status} errors inside the dialog`, async ({ page }) => {
    await session(page, 'ROLE_GLOBAL_ADMIN');
    const record = { ...alert, detectionType: 'CaÃ­da', evidenceAvailable: true };
    await page.route('**/api/alerts', route => route.fulfill({ json: [record] }));
    await page.route('**/api/alerts/alert001', route => route.fulfill({ json: { alert: record, history: [] } }));
    await page.route('**/api/alerts/alert001/evidence', route => route.fulfill({ json: [capture] }));
    await page.route('**/api/alerts/alert001/evidence/image/suppression', route => route.fulfill({ status }));
    await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
    await page.goto('/');
    await page.locator('#attention').getByRole('button', { name: /alert001/ }).click();
    await page.getByText('Revisar alerta', { exact: true }).click();
    await page.getByText('Ver evidencias').click();
    await page.getByRole('button', { name: /Retirar captura inicial/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Motivo de la retirada').fill('Motivo de prueba');
    await dialog.getByRole('button', { name: 'Confirmar retirada' }).click();
    await expect(dialog.getByRole('alert')).toContainText(message);
    await expect(dialog.getByLabel('Motivo de la retirada')).toHaveValue('Motivo de prueba');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: /Retirar captura inicial/ }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
  });
}

test('incident evidence retries an error and refreshes an empty list after denial', async ({ page }) => {
  let status = 500;
  await page.route(evidence, route => route.fulfill(status === 200 ? { json: [] } : { status }));
  await openEvidence(page);
  const panel = page.getByLabel('Evidencias multimedia');
  await expect(panel.getByRole('alert')).toContainText('No se pudo cargar');
  status = 403;
  await panel.getByText('Reintentar').click();
  await expect(panel.getByRole('alert')).toContainText('Acceso denegado');
  status = 200;
  await panel.getByText('Reintentar').click();
  await expect(panel).toContainText('No hay evidencias registradas');
});

test('mobile officer requests clip through the incident and handles lost access', async ({ page }) => {
  await session(page, 'ROLE_FIELD_OFFICER');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route(list, route => route.fulfill({ json: [incident] }));
  await page.route(evidence, route => route.fulfill({ json: [{ ...capture, id: 'clip', type: 'SELECTED_CLIP' }] }));
  await page.route(evidence + '/clip/content', route => route.fulfill({ status: 403 }));
  await openEvidence(page);
  await page.getByText('Ver clip').click();
  await expect(page.getByText(/Acceso denegado/)).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  expect(await page.locator('html').evaluate(e => e.scrollWidth)).toBe(320);
});

test('incident clip loads in the native player and closes on refresh', async ({ page }) => {
  const clip = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const data = new Promise<Blob>(resolve => { recorder.ondataavailable = event => resolve(event.data); });
    recorder.start();
    context.fillRect(0, 0, 32, 32);
    await new Promise(resolve => setTimeout(resolve, 300));
    recorder.stop();
    stream.getTracks().forEach(track => track.stop());
    return Array.from(new Uint8Array(await (await data).arrayBuffer()));
  });
  await page.route(evidence, route => route.fulfill({ json: [{ ...capture, id: 'clip', type: 'SELECTED_CLIP' }] }));
  await page.route(evidence + '/clip/content', route => route.fulfill({ body: Buffer.from(clip), contentType: 'video/webm' }));
  await openEvidence(page);
  await page.getByText('Ver clip').click();
  await expect(page.locator('video')).toHaveJSProperty('videoWidth', 300);
  await page.getByText('Actualizar evidencias').click();
  await expect(page.locator('video')).toHaveCount(0);
});

const reportUrl = '**/api/incidents/case0001/report';
const pendingReport = { incidentId: incident.id, alertId: alert.id, status: 'PENDING',
  content: null, authorId: null, completedAt: null };
const completedReport = { ...pendingReport, status: 'COMPLETED', content: 'Intervención finalizada',
  authorId: 'central1', completedAt: '2026-01-10T13:00:00Z' };

async function openReport(page: Page) {
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  await page.goto('/');
  await page.getByRole('button', { name: /Informes pendientes/ }).click();
  await page.getByRole('button', { name: /Informe ·/ }).click();
}

test('central completes a report and retains its timeline after the summary refresh', async ({ page }) => {
  let saved = false;
  await page.route(reportUrl, route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: pendingReport });
    expect(route.request().method()).toBe('PUT');
    expect(route.request().headers()['x-csrf']).toBe('test');
    expect(route.request().postDataJSON()).toEqual({ content: completedReport.content });
    saved = true;
    return route.fulfill({ json: completedReport });
  });
  await page.route('**/api/incidents/case0001/history', route => route.fulfill({ json: { entries: [{
    source: saved ? 'AUDIT' : 'DETECTION', type: saved ? 'INCIDENT_REPORT_COMPLETED' : 'INICIO',
    occurredAt: completedReport.completedAt, details: {},
  }] } }));
  await openReport(page);
  await page.getByText('Ver seguimiento').click();
  await expect(page.getByText('Detección IA · Inicio')).toBeVisible();
  await page.route(summary, route => route.fulfill({ json: {
    pendingAlerts: 1, activeIncidents: 1, pendingHumanReports: 0, pendingReports: [],
  } }));
  const submit = page.getByText('Completar informe');
  await page.getByLabel('Contenido del informe').fill('   ');
  await expect(submit).toBeDisabled();
  await page.getByLabel('Contenido del informe').fill('  ' + completedReport.content);
  await submit.click();
  await page.getByText('Volver a editar').click();
  await submit.click();
  await page.getByText('Confirmar informe').click();
  await expect(page.getByRole('button', { name: /Informe ·/ })).toHaveCount(0);
  await expect(page.getByText('Operación · Informe completado')).toBeVisible();
  await expect(page.getByText(completedReport.content)).toBeVisible();
  await expect(submit).toHaveCount(0);
});

for (const status of [403, 409]) {
  test('preserves the report draft after HTTP ' + status, async ({ page }) => {
    await page.route(reportUrl, route => route.request().method() === 'GET'
      ? route.fulfill({ json: pendingReport }) : route.fulfill({ status }));
    await openReport(page);
    const draft = page.getByLabel('Contenido del informe');
    await draft.fill('Borrador');
    await page.getByText('Completar informe').click();
    await page.getByText('Confirmar informe').click();
    await expect(page.locator('#human-report').getByRole('alert')).toContainText(status === 403 ? 'permiso' : 'cambiado');
    await expect(draft).toHaveValue('Borrador');
    if (status === 409) {
      await page.route(reportUrl, route => route.fulfill({ json: completedReport }));
      await page.getByText('Actualizar informe').click();
      await expect(page.getByText(completedReport.content)).toBeVisible();
    }
  });
}

test('looks up a completed report on mobile after a failed read', async ({ page }) => {
  const id = 'aabbccdd-1234-4321-9999-012345678901';
  const url = '**/api/incidents/' + id + '/report';
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route(url, route => route.fulfill({ status: 404 }));
  await page.goto('/');
  await page.getByRole('button', { name: /Informes pendientes/ }).click();
  await page.getByLabel('ID de incidencia resuelta').fill(id);
  await page.getByText('Consultar informe').click();
  await expect(page.getByText('Reintentar consulta')).toBeVisible();
  await page.route(url, route => route.fulfill({ json: { ...completedReport, incidentId: id } }));
  await page.getByText('Reintentar consulta').click();
  await expect(page.getByText(/Autor · central1/)).toBeVisible();
  await expect(page.getByText('Completar informe')).toHaveCount(0);
  expect(await page.locator('html').evaluate(e => e.scrollWidth)).toBe(320);
});

test('officer can clear a camera filter after losing the last assignment there', async ({ page }) => {
  await session(page, 'ROLE_FIELD_OFFICER');
  await page.route(list, route => route.fulfill({ json: [incident] }));
  await page.goto('/');
  const panel = page.locator('#attention');
  await panel.getByText('Filtros', { exact: true }).click();
  const camera = panel.getByLabel('Cámara');
  await camera.selectOption('c');
  await page.route(list, route => route.fulfill({ json: [{ ...incident, id: 'case0002', cameraId: 'other' }] }));
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(panel.getByText(/Sin resultados/)).toBeVisible();
  await expect(camera.locator('option:checked')).toHaveText('Cámara fuera del listado');
  await camera.selectOption('');
  await expect(panel.getByRole('button', { name: /case0002/ })).toBeVisible();
});

test('portable MP4 evidence opens in the native player', async ({ page }) => {
  const { readFile } = await import('node:fs/promises');
  const clip = await readFile(new URL('./fixtures/selected-clip.mp4', import.meta.url));
  await page.route(evidence, route => route.fulfill({ json: [{ ...capture, id: 'clip', type: 'SELECTED_CLIP' }] }));
  await page.route(evidence + '/clip/content', route => route.fulfill({ body: clip, contentType: 'video/mp4' }));
  await openEvidence(page);
  await page.getByText('Ver clip').click();
  const player = page.locator('video');
  await expect(player).toBeVisible();
  await expect(player).toHaveAttribute('controls', '');
  const supported = await player.evaluate(element => (element as HTMLVideoElement).canPlayType('video/mp4; codecs="avc1.42E01E"'));
  if (supported) await expect.poll(() => player.evaluate(element => (element as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
  await page.getByText('Actualizar evidencias').click();
  await expect(player).toHaveCount(0);
});

test('deleted camera history stays attached to its id after reference reuse', async ({ page }) => {
  await page.route('**/api/cameras', route => route.fulfill({ json: [{ id: 'replacement', technicalReference: 'CAM01' }] }));
  await page.route('**/api/incidents/case0001/history', route => route.fulfill({ json: { cameraId: 'c', entries: [activation] } }));
  await page.route('**/api/incidents/case0001/evidence', route => route.fulfill({ json: [] }));
  await page.goto('/');
  const row = page.locator('#attention').getByRole('button', { name: /case0001/ });
  await expect(row).not.toContainText('CAM01');
  await row.click();
  await expect(page.getByLabel('Detalle operativo')).toContainText('Cámara: c');
  await page.getByText('Ver seguimiento').click();
  await expect(page.getByText('Cámara histórica: c')).toBeVisible();
  await page.getByText('Ver evidencias').click();
  await expect(page.getByText('No hay evidencias registradas.')).toBeVisible();
});
