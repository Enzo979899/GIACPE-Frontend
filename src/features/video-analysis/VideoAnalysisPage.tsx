import { useCallback, useEffect, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
import type { CamerasPort } from '../cameras/cameras.ts';
import type { AnalysisJob, VideoAnalysisPort } from './videoAnalysis.ts';
import { readAiReport, statusLabels } from './videoAnalysis.ts';

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;

export function VideoAnalysisPage({ api, cameras, canUpload, onExpired }: {
  api: VideoAnalysisPort; cameras: CamerasPort; canUpload: boolean; onExpired: () => void;
}) {
  const loadCameras = useCallback(() => cameras.list(), [cameras]);
  const loadJobs = useCallback(() => api.list(), [api]);
  const records = useRecords(loadCameras, onExpired);
  const jobs = useRecords(loadJobs, onExpired);
  const [cameraId, setCameraId] = useState('');
  const [video, setVideo] = useState<File>();
  const [job, setJob] = useState<AnalysisJob>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!job || job.status === 'SUCCEEDED' || job.status === 'FAILED') return;
    let active = true;
    const poll = () => {
      void api.get(job.id).then(next => {
        if (active && next.id === job.id) setJob(next);
      }).catch(failure => {
        if (!active) return;
        if (failure instanceof HttpError && failure.status === 401) onExpired();
      });
    };
    const timer = window.setInterval(() => {
      poll();
    }, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [api, job, onExpired]);

  async function submit() {
    if (!cameraId || !video || busy) return;
    if (video.size > MAX_VIDEO_BYTES) {
      setError('Selecciona un vídeo MP4 de hasta 1 GB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setJob(await api.create(cameraId, video));
    } catch (failure) {
      if (failure instanceof HttpError && failure.status === 401) onExpired();
      else if (failure instanceof HttpError && failure.status === 403) setError('No tienes permiso para subir vídeos.');
      else if (failure instanceof HttpError && failure.status === 400) setError('Selecciona un vídeo MP4 válido de hasta 1 GB.');
      else setError('No se pudo crear el trabajo de análisis.');
    } finally {
      setBusy(false);
    }
  }

  return <Panel>
    <h2>Análisis de vídeo</h2>
    <p className="text-muted">Sube un MP4 para enviarlo al pipeline de IA. El vídeo se conserva en Spring y Python lo procesa temporalmente.</p>
    {records.loading && <p role="status">Cargando cámaras…</p>}
    {records.loadError && <p role="alert">No se pudieron cargar las cámaras. <Button variant="secondary" onClick={records.reload}>Reintentar</Button></p>}
    {error && <p role="alert">{error}</p>}
    {canUpload && !records.loading && !records.loadError && <form className="compact-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <Field label="Cámara de origen">
        <select value={cameraId} disabled={busy} onChange={event => setCameraId(event.target.value)} required>
          <option value="">Selecciona una cámara</option>
          {(records.data ?? []).filter(camera => camera.status === 'ACTIVE').map(camera => (
            <option key={camera.id} value={camera.id}>{camera.technicalReference}</option>
          ))}
        </select>
      </Field>
      <Field label="Vídeo MP4">
        <input type="file" accept="video/mp4,.mp4" disabled={busy} required
          onChange={event => setVideo(event.target.files?.[0])} />
      </Field>
      <Button type="submit" disabled={busy || !cameraId || !video}>Enviar a análisis</Button>
    </form>}
    {!canUpload && <p className="text-muted">Tu rol puede consultar los trabajos, pero no subir vídeos.</p>}
    {job && <section className="space-y-2 border-t border-line pt-4" aria-live="polite">
      <h3>Trabajo {job.id.slice(0, 8)}</h3>
      <p>{job.fileName} · {statusLabels[job.status]}</p>
      {job.status === 'FAILED' && <p role="alert">{job.error ?? 'El análisis falló.'}</p>}
      {job.status === 'SUCCEEDED' && <p role="status">El resultado del análisis se ha recibido en Spring.</p>}
      <AnalysisReport result={job.result} />
    </section>}
    <section className="space-y-2 border-t border-line pt-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3>Trabajos recientes</h3>
        <Button variant="secondary" disabled={jobs.loading} onClick={jobs.reload}>Actualizar</Button>
      </div>
      {jobs.loading && <p role="status">Cargando trabajos…</p>}
      {jobs.loadError && <p role="alert">No se pudieron cargar los trabajos.</p>}
      {!jobs.loading && !jobs.loadError && !jobs.data?.length && <p className="text-muted">Todavía no hay vídeos subidos.</p>}
      {jobs.data && jobs.data.length > 0 && <ul className="facility-list">
        {jobs.data.map(item => <li key={item.id}>
          <div>
            <strong>{item.fileName}</strong>
            <p className="text-sm text-muted">{statusLabels[item.status]} · {item.id.slice(0, 8)}</p>
            {item.error && <p role="alert" className="text-sm">{item.error}</p>}
            <AnalysisReport result={item.result} />
          </div>
        </li>)}
      </ul>}
    </section>
  </Panel>;
}

function AnalysisReport({ result }: { result: string | null }) {
  const report = readAiReport(result);
  if (!report) return null;
  return <details className="space-y-2">
    <summary className="cursor-pointer text-mint">Informe de IA</summary>
    {report.pending && <p role="status" className="text-sm">Pendiente de revisión humana: Qwen no pudo decidir de forma suficiente.</p>}
    {report.suppressed && <p role="status" className="text-sm">Qwen no confirmó la detección; la evidencia queda conservada para consulta.</p>}
    {report.available ? <>
      <p className="text-sm text-muted">Informe generado por IA; requiere revisión humana.</p>
      <p className="whitespace-pre-wrap text-sm">{report.text}</p>
    </> : <p className="text-sm">El informe de IA no está disponible. Revisa el caso manualmente.</p>}
  </details>;
}
