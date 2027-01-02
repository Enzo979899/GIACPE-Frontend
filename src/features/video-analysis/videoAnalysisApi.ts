import { readJson, writeMultipart } from '../../shared/http/client.ts';
import type { AnalysisJob, VideoAnalysisPort, VisualDetection } from './videoAnalysis.ts';

const path = '/api/video-analysis/jobs';

export const videoAnalysisApi: VideoAnalysisPort = {
  list: () => readJson<AnalysisJob[]>(path),
  create: (cameraId, video) => {
    const form = new FormData();
    form.append('cameraId', cameraId);
    form.append('video', video);
    return writeMultipart<AnalysisJob>(path, form);
  },
  get: id => readJson<AnalysisJob>(path + '/' + encodeURIComponent(id)),
  detections: id => readJson<VisualDetection[]>(path + '/' + encodeURIComponent(id) + '/detections'),
  visualStatus: id => readJson<{ available: boolean; complete: boolean; batches: number }>(
    path + '/' + encodeURIComponent(id) + '/detections/status'),
};
