import { useCallback, useEffect, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import { useRecords } from '../../shared/useRecords.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Field, FileField } from '../../shared/ui/Field.tsx';
import { EmptyState, MasterDetail, StatusBadge, SummaryFilters, WorkspaceHeader } from '../../shared/ui/Workspace.tsx';
import type { CamerasPort } from '../cameras/cameras.ts';
import type { AnalysisJob, VideoAnalysisPort } from './videoAnalysis.ts';
import { readAiReport, statusLabels } from './videoAnalysis.ts';
import { DetectionPlayer } from './DetectionPlayer.tsx';
import { aiReportEs } from '../../shared/locale/es.ts';

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;

export function VideoAnalysisPage({ api, cameras, canUpload, onExpired }: {
  api: VideoAnalysisPort; cameras: CamerasPort; canUpload: boolean; onExpired: () => void;
}) {
  const loadCameras = useCallback(() => cameras.list(), [cameras]);
  const [submitted, setSubmitted] = useState<AnalysisJob>();
  const [submittedVideo, setSubmittedVideo] = useState<File>();
  const loadJobs = useCallback(async () => {
    const list = await api.list();
    if (!submitted || list.some(item => item.id === submitted.id)) return list;
    return [await api.get(submitted.id), ...list];
  }, [api, submitted]);
  const records = useRecords(loadCameras, onExpired);
  const jobs = useRecords(loadJobs, onExpired);
  const [cameraId, setCameraId] = useState('');
  const [video, setVideo] = useState<File>();
  const [selected, select] = useState('');
  const [upload, showUpload] = useState(false);
  const [scope, filter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const list = jobs.loadError ? [] : jobs.data ?? [];
  const group = (item: AnalysisJob) => item.status === 'DISPATCHED' ? 'RUNNING' : item.status;
  const visible = list.filter(item => !scope || group(item) === scope);
  const job = visible.find(item => item.id === selected) ?? visible[0];
  const catalog = records.loadError ? [] : records.data ?? [];
  const cameraNames = new Map(catalog.map(camera => [camera.id, camera.technicalReference]));
  const activeCameras = catalog.filter(camera => camera.status === 'ACTIVE');
  const polling = list.some(item => group(item) === 'RUNNING' || item.status === 'QUEUED');
  const reload = jobs.reload;
  useEffect(() => {
    if (!polling || jobs.loading || jobs.loadError) return;
    const timer = window.setTimeout(() => { if (!document.hidden) reload(); }, 3000);
    const resume = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [polling, jobs.loading, jobs.loadError, reload]);

  function startUpload(id = '') {
    setError('');
    setVideo(undefined);
    setCameraId(id);
    showUpload(true);
  }

  async function submit() {
    if (!cameraId || !video || busy) return;
    if (!video.size || video.size > MAX_VIDEO_BYTES || !/\.mp4$/i.test(video.name)) {
      setError('Selecciona un vídeo MP4 de hasta 1 GB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await api.create(cameraId, video);
      setSubmitted(created);
      setSubmittedVideo(video);
      filter('');
      select(created.id);
      showUpload(false);
      setVideo(undefined);
      jobs.reload();
    } catch (failure) {
      if (failure instanceof HttpError && failure.status === 401) onExpired();
      else if (failure instanceof HttpError && failure.status === 403) setError('No tienes permiso para subir vídeos.');
      else if (failure instanceof HttpError && [400, 413, 415].includes(failure.status)) setError('Selecciona un vídeo MP4 válido de hasta 1 GB.');
      else setError('No se pudo crear el trabajo de análisis.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="work-page space-y-4">
    <WorkspaceHeader title="Análisis de vídeo" refresh={reload} disabled={jobs.loading || busy}>
      {canUpload && <Button variant={upload ? 'secondary' : 'primary'} disabled={busy}
        aria-expanded={upload} onClick={() => {
          if (upload) { showUpload(false); setError(''); setVideo(undefined); }
          else startUpload();
        }}>{upload ? 'Cancelar' : 'Nuevo análisis'}</Button>}
    </WorkspaceHeader>
    {records.loading && <p role="status">Cargando cámaras…</p>}
    {records.loadError && <p role="alert">No se pudieron cargar las cámaras. <Button variant="secondary" onClick={records.reload}>Reintentar</Button></p>}
    {error && <p role="alert">{error}</p>}
    {upload && canUpload && !records.loading && !records.loadError && <form className="max-h-[30dvh] overflow-auto grid gap-4 rounded-lg border border-line bg-surface p-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <p className="text-sm text-muted lg:col-span-full">{activeCameras.length ? 'Selecciona la cámara de origen y un vídeo MP4 de hasta 1 GB.' : 'No hay cámaras activas disponibles.'}</p>
      <Field label="Cámara de origen">
        <select value={cameraId} disabled={busy} onChange={event => setCameraId(event.target.value)} required>
          <option value="">Selecciona una cámara</option>
          {activeCameras.map(camera => (
            <option key={camera.id} value={camera.id}>{camera.technicalReference}</option>
          ))}
        </select>
      </Field>
      <FileField label="Vídeo MP4"
        accept="video/mp4,.mp4" disabled={busy} onSelect={setVideo} />
      <Button type="submit" disabled={busy || !cameraId || !video}>{busy ? 'Enviando…' : 'Enviar a análisis'}</Button>
    </form>}
    <SummaryFilters label="Filtrar trabajos" value={scope} onChange={value => { filter(value); select(''); }}
      options={['', 'QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED'].map((id, i) => ({
        id, label: ['Todos', 'En cola', 'En proceso', 'Completados', 'Fallidos'][i],
        count: list.filter(item => !id || group(item) === id).length,
      }))} />
    {jobs.loading && !jobs.data && <p role="status">Cargando trabajos…</p>}
    {jobs.loadError && <p role="alert">No se pudieron actualizar los trabajos. <Button variant="secondary" onClick={reload}>Reintentar</Button></p>}
    {submitted && jobs.loadError && <p role="status">Vídeo enviado. Actualiza la lista para consultar el resultado.</p>}
    {jobs.data && !jobs.loadError && <MasterDetail back="Volver a trabajos" close={() => select('')}
      active={selected === job?.id ? selected : undefined} placeholder="Selecciona un trabajo para consultar el resultado."
      list={<>
        <h3>Trabajos recientes · {visible.length}</h3>
        {!visible.length && <EmptyState>{list.length ? 'Sin trabajos para este filtro.' : 'Todavía no hay vídeos subidos.'}</EmptyState>}
        <ul>{visible.map(item => <li key={item.id}>
          <button type="button" className="directory-row" aria-pressed={job?.id === item.id} data-row={item.id}
            onClick={() => select(item.id)}>
            <span><strong>{item.fileName}</strong>
              <small>{cameraNames.get(item.cameraId) ?? item.cameraId} · {new Date(item.createdAt).toLocaleString('es-ES')}</small>
            </span>
            <StatusBadge tone={item.status === 'FAILED' ? 'danger' : item.status === 'SUCCEEDED' ? 'positive' : 'neutral'}>
              {statusLabels[item.status]}
            </StatusBadge>
            {readAiReport(item.result)?.pending && <span className="text-amber-300">Revisión pendiente</span>}
          </button>
        </li>)}</ul>
      </>}>
      {job && <section key={job.id} aria-live="polite" className="space-y-4">
        <h3 className="text-xl">{job.fileName}</h3>
        <p>{cameraNames.get(job.cameraId) ?? job.cameraId} · {statusLabels[job.status]}</p>
        <p className="text-sm text-muted">Trabajo {job.id.slice(0, 8)} · Actualizado el {new Date(job.updatedAt).toLocaleString('es-ES')}</p>
        {job.status !== 'FAILED' && <DetectionPlayer job={job} api={api} file={job.id === submitted?.id ? submittedVideo : undefined} />}
        {job.status === 'FAILED' && <>
          <p role="alert">{job.error ?? 'El análisis falló.'}</p>
          {canUpload && !upload && <Button variant="secondary" onClick={() => startUpload(
            activeCameras.some(c => c.id === job.cameraId) ? job.cameraId : '')}>Seleccionar otro vídeo</Button>}
        </>}
        {job.status === 'SUCCEEDED' && !readAiReport(job.result) && <p>Trabajo completado sin informe disponible.</p>}
        <AnalysisReport result={job.result} />
      </section>}
    </MasterDetail>}
  </div>;
}

function AnalysisReport({ result }: { result: string | null }) {
  const report = readAiReport(result);
  if (!report) return null;
  return <details open className="space-y-2">
    <summary className="cursor-pointer text-mint">Informe de IA</summary>
    {report.pending && <p role="status" className="text-sm">Pendiente de revisión humana: el análisis no fue concluyente.</p>}
    {report.suppressed && <p role="status" className="text-sm">La IA no confirmó la detección; la evidencia queda conservada para consulta.</p>}
    {report.available ? <>
      <p className="text-sm text-muted">Informe generado por IA; requiere revisión humana.</p>
      <p className="whitespace-pre-wrap text-sm">{aiReportEs(report.text)}</p>
    </> : <p className="text-sm">El informe de IA no está disponible. Revisa el caso manualmente.</p>}
  </details>;
}
