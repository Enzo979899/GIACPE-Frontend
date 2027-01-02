import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnalysisJob, VideoAnalysisPort, VisualDetection } from './videoAnalysis.ts';
import { detectionLabel } from '../../shared/locale/es.ts';

export function DetectionPlayer({ job, api, file }: {
  job: AnalysisJob; api: VideoAnalysisPort; file?: File;
}) {
  const url = useMemo(() => file ? URL.createObjectURL(file)
    : '/api/video-analysis/jobs/' + encodeURIComponent(job.id) + '/playback', [file, job.id]);
  const [items, setItems] = useState<VisualDetection[]>([]);
  const [visualStatus, setVisualStatus] = useState<{ available: boolean; complete: boolean; batches: number }>();
  const [error, setError] = useState('');
  const [show, setShow] = useState(true);
  const [confidence, setConfidence] = useState(true);
  const [progress, setProgress] = useState<{ model: string; phase: string; processedSecond: number }>();
  const [finished, setFinished] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const waitingRef = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  let decision = '';
  try {
    const result = JSON.parse(job.result ?? '{}') as { alertDecision?: string };
    decision = result.alertDecision === 'SUPPRESSED_BY_QWEN' ? 'El análisis contextual descartó los indicios.'
      : result.alertDecision === 'PENDING_HUMAN_REVIEW' ? 'Pendiente de revisión humana.'
      : result.alertDecision === 'ALERT_ALLOWED_BY_QWEN' ? 'Análisis contextual completado.'
      : '';
  } catch { /* Los trabajos antiguos pueden no contener un resultado JSON. */ }

  useEffect(() => {
    return () => { if (file) URL.revokeObjectURL(url); };
  }, [file, url]);

  useEffect(() => {
    let active = true;
    api.detections(job.id).then(result => {
      if (active) { setItems(result); setError(''); }
    }).catch(() => {
      if (active) setError('No se pudieron cargar las detecciones.');
    });
    api.visualStatus(job.id).then(result => {
      if (active) setVisualStatus(result);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [api, job.id, job.status]);

  useEffect(() => {
    if (!['QUEUED', 'DISPATCHED', 'RUNNING'].includes(job.status)) return;
    let active = true;
    const refresh = () => {
      void api.visualStatus(job.id).then(result => { if (active) setVisualStatus(result); }).catch(() => undefined);
      return api.detections(job.id).then(result => {
        if (active) { setItems(result); setError(''); }
      }).catch(() => { if (active) setError('No se pudieron actualizar las detecciones.'); });
    };
    const source = typeof EventSource === 'undefined' ? undefined
      : new EventSource('/api/video-analysis/jobs/' + encodeURIComponent(job.id) + '/events');
    source?.addEventListener('progress', message => {
      try {
        const event = JSON.parse((message as MessageEvent).data) as {
          model: string; phase: string; processedSecond: number;
        };
        if (active && Number.isFinite(event.processedSecond)) {
          setProgress(event);
          void refresh();
        }
      } catch { /* Se recuperará el estado en la siguiente consulta. */ }
    });
    source?.addEventListener('complete', () => {
      if (active) { setFinished(true); void refresh(); }
      source.close();
    });
    const fallback = window.setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
    return () => { active = false; source?.close(); window.clearInterval(fallback); };
  }, [api, job.id, job.status]);

  useEffect(() => {
    if (!waitingRef.current || !show || finished || !progress) return;
    const element = video.current;
    if (element && element.currentTime + 0.2 < progress.processedSecond) {
      waitingRef.current = false;
      setWaiting(false);
      void element.play().catch(() => undefined);
    }
  }, [progress, show, finished]);

  const limit = show && !finished && job.status !== 'SUCCEEDED' && progress
    && progress.phase !== 'COMPLETED' ? progress.processedSecond : undefined;
  const enforceLimit = () => {
    const element = video.current;
    if (!element || limit === undefined || element.currentTime <= limit + 0.1) return;
    element.currentTime = Math.max(0, limit);
    waitingRef.current = true;
    setWaiting(true);
    element.pause();
  };

  useEffect(() => {
    const element = video.current;
    const layer = canvas.current;
    if (!element || !layer) return;
    let frame = 0;
    const draw = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      layer.width = Math.round(width * ratio);
      layer.height = Math.round(height * ratio);
      const context = layer.getContext('2d');
      if (!context) return;
      context.scale(ratio, ratio);
      context.clearRect(0, 0, width, height);
      if (!show) return;
      const active = items.filter(item => Math.abs(item.second - element.currentTime) < 0.3);
      for (const item of active) {
        const [left, top, right, bottom] = item.box;
        if (![left, top, right, bottom].every(Number.isFinite)) continue;
        const x = left * width;
        const y = top * height;
        context.strokeStyle = '#f4bf68';
        context.lineWidth = 2;
        context.strokeRect(x, y, (right - left) * width, (bottom - top) * height);
        const label = detectionLabel(item.type) + ' · ' + item.model +
          (confidence && item.confidence !== null ? ' · ' + Math.round(item.confidence * 100) + '%' : '');
        context.font = '12px sans-serif';
        const labelWidth = context.measureText(label).width + 8;
        context.fillStyle = '#141719';
        context.fillRect(x, Math.max(0, y - 19), labelWidth, 19);
        context.fillStyle = '#ffffff';
        context.fillText(label, x + 4, Math.max(13, y - 5));
      }
    };
    const refresh = () => { draw(); frame = requestAnimationFrame(refresh); };
    frame = requestAnimationFrame(refresh);
    return () => cancelAnimationFrame(frame);
  }, [items, show, confidence, url]);

  return <section aria-label="Vídeo con detecciones" className="space-y-2">
    <div className="relative w-fit max-w-full">
      {url && <video ref={video} controls playsInline src={url} className="block max-h-[50dvh] max-w-full"
        onTimeUpdate={enforceLimit} onSeeking={enforceLimit}
        onError={() => setError('No se pudo reproducir el vídeo original.')} />}
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
    <p className="text-sm text-muted">Vídeo original · Recuadros del modelo {job.status !== 'SUCCEEDED' && '(provisionales)'}</p>
    {progress && !finished && job.status !== 'SUCCEEDED' && <p role="status" className="text-sm">
      {progress.phase === 'CONTEXT' ? 'Revisión contextual' : `Modelo ${progress.model} · ${progress.phase === 'COMPLETED' ? 'completado' : 'analizando hasta'} ${progress.processedSecond.toFixed(1)} s`}
      {waiting && show ? ' · Esperando al análisis' : ''}
    </p>}
    {decision && <p className="text-sm">{decision} Esta conclusión se aplica al análisis, no a cada recuadro.</p>}
    <div className="flex flex-wrap gap-4 text-sm">
      <label><input type="checkbox" checked={show} onChange={event => { setShow(event.target.checked); if (!event.target.checked) { waitingRef.current = false; setWaiting(false); } }} /> Mostrar detecciones</label>
      <label><input type="checkbox" checked={confidence} onChange={event => setConfidence(event.target.checked)} /> Mostrar confianza</label>
    </div>
    {items.length > 0 && <div className="flex flex-wrap gap-2 text-sm" aria-label="Instantes detectados">
      {items.slice(0, 20).map((item, index) => <button key={item.id ?? `${item.model}-${item.second}-${index}`} type="button"
        className="rounded border border-line px-2 py-1" onClick={() => { if (video.current) video.current.currentTime = item.second; }}>
        {detectionLabel(item.type)} · {item.second.toFixed(1)} s
      </button>)}
    </div>}
    {job.status === 'SUCCEEDED' && !items.length && !error && <p>
      {visualStatus?.complete ? 'Análisis completado sin detecciones visuales.'
        : 'No hay datos visuales completos para este trabajo; el vídeo original sigue disponible.'}
    </p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
