export type AnalysisStatus = 'QUEUED' | 'DISPATCHED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';

export type AnalysisJob = {
  id: string;
  videoId: string;
  cameraId: string;
  fileName: string;
  status: AnalysisStatus;
  result: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export interface VideoAnalysisPort {
  list(): Promise<AnalysisJob[]>;
  create(cameraId: string, video: File): Promise<AnalysisJob>;
  get(id: string): Promise<AnalysisJob>;
  detections(id: string): Promise<VisualDetection[]>;
  visualStatus(id: string): Promise<{ available: boolean; complete: boolean; batches: number }>;
}

export type VisualDetection = {
  id?: string;
  frame?: number | null;
  second: number;
  type: string;
  model: string;
  confidence: number | null;
  box: [number, number, number, number];
};

export type AiReport = {
  text: string;
  available: boolean;
  pending: boolean;
  suppressed: boolean;
};

export function readAiReport(result: string | null): AiReport | null {
  if (!result) return null;
  try {
    const parsed: unknown = JSON.parse(result);
    if (!parsed || typeof parsed !== 'object') return null;
    const root = parsed as Record<string, unknown>;
    const pending = root.alertDecision === 'PENDING_HUMAN_REVIEW';
    const suppressed = root.alertDecision === 'SUPPRESSED_BY_QWEN';
    if ('aiReport' in root && typeof root.aiReport === 'string' && root.aiReport.trim()) {
      return { available: true, text: root.aiReport, pending, suppressed };
    }
    if (!('contextDocuments' in root) || !Array.isArray(root.contextDocuments)) return null;
    for (const document of root.contextDocuments) {
      if (!document || typeof document !== 'object' || document.documentType !== 'qwen.context.es.v1'
        || !document.payload || typeof document.payload !== 'object') continue;
      const payload = document.payload as Record<string, unknown>;
      if (payload.status === 'UNAVAILABLE') return { available: false, text: '', pending, suppressed };
      if (typeof payload.text === 'string' && payload.text.trim()) {
        return { available: true, text: payload.text, pending, suppressed };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const statusLabels: Record<AnalysisStatus, string> = {
  QUEUED: 'En cola',
  DISPATCHED: 'Enviado a IA',
  RUNNING: 'Analizando',
  SUCCEEDED: 'Completado',
  FAILED: 'Fallido',
};
