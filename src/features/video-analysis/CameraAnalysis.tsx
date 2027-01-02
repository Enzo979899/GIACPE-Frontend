import { useCallback, useEffect, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { FileField } from '../../shared/ui/Field.tsx';
import { useRecords } from '../../shared/useRecords.ts';
import type { AnalysisJob, VideoAnalysisPort } from './videoAnalysis.ts';
import { statusLabels } from './videoAnalysis.ts';
import { DetectionPlayer } from './DetectionPlayer.tsx';

export function CameraAnalysis({ cameraId, active, canUpload, api, onExpired }: {
  cameraId: string; active: boolean; canUpload: boolean; api: VideoAnalysisPort; onExpired: () => void;
}) {
  const load = useCallback(() => api.list(), [api]);
  const jobs = useRecords(load, onExpired);
  const [submitted, setSubmitted] = useState<AnalysisJob>();
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = submitted?.cameraId === cameraId ? submitted : jobs.data?.find(job => job.cameraId === cameraId);
  const jobId = current?.id;
  const jobStatus = current?.status;
  const reload = jobs.reload;

  useEffect(() => {
    if (!jobId || !jobStatus || !['QUEUED', 'DISPATCHED', 'RUNNING'].includes(jobStatus)) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        api.get(jobId).then(result => {
          setSubmitted(result);
          reload();
        }).catch(() => undefined);
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [api, jobId, jobStatus, reload]);

  async function submit() {
    if (!file || busy || !active) return;
    if (!file.size || file.size > 1024 * 1024 * 1024 || !/\.mp4$/i.test(file.name)) {
      setError('Selecciona un vídeo MP4 de hasta 1 GB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await api.create(cameraId, file);
      setSubmitted(created);
      setPreview(file);
      setFile(undefined);
      jobs.reload();
    } catch (failure) {
      if (failure instanceof HttpError && failure.status === 401) onExpired();
      else setError('No se pudo enviar el vídeo para su análisis.');
    } finally {
      setBusy(false);
    }
  }

  return <section aria-label="Análisis de vídeo de la cámara" className="space-y-3">
    <h3 className="text-lg">Análisis de vídeo</h3>
    {canUpload && active && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <FileField label="Vídeo MP4" accept="video/mp4,.mp4" disabled={busy} onSelect={setFile} />
      <Button type="submit" disabled={!file || busy}>{busy ? 'Enviando…' : 'Enviar a análisis'}</Button>
    </form>}
    {canUpload && !active && <p>Activa la cámara para analizar un vídeo.</p>}
    {error && <p role="alert">{error}</p>}
    {jobs.loadError && <p role="alert">No se pudo consultar el historial de análisis.</p>}
    {current && current.cameraId === cameraId && <>
      <p>{current.fileName} · {statusLabels[current.status]}</p>
      <DetectionPlayer key={current.id} api={api} job={current} file={current.id === submitted?.id ? preview : undefined} />
    </>}
  </section>;
}
