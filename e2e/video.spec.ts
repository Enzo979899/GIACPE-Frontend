import { test, expect } from './mockApi.ts';
import { readFileSync } from 'node:fs';

const jobs = '**/api/video-analysis/jobs';
const job = {
  id: 'job1', videoId: 'v1', cameraId: 'c', fileName: 'patio.mp4', createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:01:00Z', result: null, error: null, status: 'QUEUED',
};

test.beforeEach(async ({ page }) => {
  await page.route('**/api/notifications', r => r.fulfill({ json: [] }));
  await page.route('**/api/video-analysis/jobs/*/detections', r => r.fulfill({ json: [] }));
  await page.route('**/api/video-analysis/jobs/*/detections/status', r => r.fulfill({
    json: { available: false, complete: false, batches: 0 },
  }));
  await page.route('**/api/video-analysis/jobs/*/events', r => r.fulfill({
    contentType: 'text/event-stream', body: ': keepalive\n\n',
  }));
  await page.route('**/api/video-analysis/jobs/*/playback', r => r.fulfill({ status: 404 }));
  await page.route('**/api/cameras', r => r.fulfill({ json: [
    { id: 'c', technicalReference: 'Patio', status: 'ACTIVE' },
    { id: 'inactive', technicalReference: 'Acceso', status: 'INACTIVE' },
  ] }));
});

test('administrator uploads a video and follows the job through the queue', async ({ page }) => {
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'admin@example.test', roles: ['ROLE_GLOBAL_ADMIN'] } }));
  await page.route('**/api/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF', token: 'test' } }));
  let created = false;
  let completed = false;
  await page.route(jobs, r => {
    if (r.request().method() === 'POST') {
      expect(r.request().headers()['x-csrf']).toBe('test');
      expect(r.request().postDataBuffer()?.toString()).toContain('filename="patio.mp4"');
      created = true;
      return r.fulfill({ json: job });
    }
    return r.fulfill({ json: !created ? [] : completed ? [{ ...job, status: 'SUCCEEDED',
      result: JSON.stringify({ aiReport: 'Revisar el acceso', alertDecision: 'PENDING_HUMAN_REVIEW' }),
    }] : [job] });
  });
  await page.goto('/analisis-video');
  await page.getByRole('button', { name: 'Nuevo análisis' }).click();
  await expect(page.getByLabel('Cámara de origen').locator('option')).toHaveCount(2);
  await page.getByLabel('Cámara de origen').selectOption('c');
  await page.getByLabel('Vídeo MP4').setInputFiles({ name: 'patio.mp4', mimeType: 'video/mp4', buffer: Buffer.from('test') });
  await page.getByRole('button', { name: 'Enviar a análisis' }).click();
  await expect(page.getByRole('button', { name: 'En cola 1' })).toBeVisible();
  completed = true;
  await expect(page.getByText('Revisar el acceso')).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole('status').getByText(/Pendiente de revisión humana/)).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(1);
});

test('manager filters failures on mobile without upload controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] } }));
  await page.route(jobs, r => r.fulfill({ json: [
    { ...job, status: 'FAILED', error: 'Vídeo no compatible.' },
    { ...job, id: 'job2', fileName: 'exterior.mp4', status: 'SUCCEEDED' },
  ] }));
  await page.goto('/analisis-video');
  await page.getByRole('button', { name: 'Fallidos 1' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: /patio.mp4/ }).click();
  await expect(page.getByRole('alert')).toContainText('Vídeo no compatible');
  await expect(page.getByRole('button', { name: /Nuevo análisis|Seleccionar otro vídeo/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Volver a trabajos/ }).click();
  await expect(page.getByRole('button', { name: /patio.mp4/ })).toBeFocused();
  expect(await page.locator('html').evaluate(el => el.scrollWidth)).toBe(320);
});

test('analysis keeps the historical camera id when a reference is reused', async ({ page }) => {
  await page.route('**/api/auth/me', r => r.fulfill({ json: { email: 'manager@example.test', roles: ['ROLE_MANAGER'] } }));
  await page.route('**/api/cameras', r => r.fulfill({ json: [{ id: 'other', technicalReference: 'Patio', status: 'ACTIVE' }] }));
  await page.route(jobs, r => r.fulfill({ json: [{ ...job, status: 'SUCCEEDED' }] }));
  await page.goto('/analisis-video');
  await page.getByRole('button', { name: /patio.mp4/ }).click();
  await expect(page.getByText(/^c · /).last()).toBeVisible();
  await expect(page.getByText(/^Patio · /)).toHaveCount(0);
});

test('completed analysis draws detections over the original video and allows hiding them', async ({ page }) => {
  await page.route('**/api/auth/me', r => r.fulfill({ json: {
    email: 'manager@example.test', roles: ['ROLE_MANAGER'],
  } }));
  await page.route(jobs, r => r.fulfill({ json: [{ ...job, status: 'SUCCEEDED' }] }));
  await page.route('**/api/video-analysis/jobs/job1/detections', r => r.fulfill({ json: [{
    second: 0, type: 'GUN', model: 'yolo11m', confidence: 0.8, box: [0.1, 0.1, 0.8, 0.8],
  }] }));
  await page.route('**/api/video-analysis/jobs/job1/playback', r => r.fulfill({
    contentType: 'video/mp4', body: readFileSync('e2e/fixtures/selected-clip.mp4'),
  }));
  await page.goto('/analisis-video');
  await page.getByRole('button', { name: /patio.mp4/ }).click();
  const layer = page.getByRole('region', { name: 'Vídeo con detecciones' }).locator('canvas');
  await expect.poll(() => layer.evaluate(canvas => {
    const layer = canvas as HTMLCanvasElement;
    const data = layer.getContext('2d')?.getImageData(0, 0, layer.width, layer.height).data;
    return data ? data.some((byte, index) => index % 4 === 3 && byte > 0) : false;
  })).toBe(true);
  await page.getByLabel('Mostrar detecciones').uncheck();
  await expect.poll(() => layer.evaluate(canvas => {
    const layer = canvas as HTMLCanvasElement;
    const data = layer.getContext('2d')?.getImageData(0, 0, layer.width, layer.height).data;
    return data ? data.some((byte, index) => index % 4 === 3 && byte > 0) : false;
  })).toBe(false);
});

test('running analysis receives progress and provisional detections', async ({ page }) => {
  await page.route('**/api/auth/me', r => r.fulfill({ json: {
    email: 'manager@example.test', roles: ['ROLE_MANAGER'],
  } }));
  await page.route(jobs, r => r.fulfill({ json: [{ ...job, status: 'RUNNING' }] }));
  await page.route('**/api/video-analysis/jobs/job1/events', r => r.fulfill({
    contentType: 'text/event-stream',
    body: 'id: 1\nevent: progress\ndata: {"model":"yolo11m","phase":"RUNNING","processedSecond":5}\n\n',
  }));
  await page.route('**/api/video-analysis/jobs/job1/detections', r => r.fulfill({ json: [{
    second: 0, type: 'GUN', model: 'yolo11m', confidence: 0.8, box: [0.1, 0.1, 0.8, 0.8],
  }] }));
  await page.route('**/api/video-analysis/jobs/job1/playback', r => r.fulfill({
    contentType: 'video/mp4', body: readFileSync('e2e/fixtures/selected-clip.mp4'),
  }));
  await page.goto('/analisis-video');
  await page.getByRole('button', { name: /patio.mp4/ }).click();
  await expect(page.getByRole('status').getByText(/Modelo yolo11m · analizando hasta 5.0 s/)).toBeVisible();
  await expect(page.getByText('Vídeo original · Recuadros del modelo (provisionales)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Arma · 0.0 s' })).toBeVisible();
});
