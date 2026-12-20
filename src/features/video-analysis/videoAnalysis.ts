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
}

export const statusLabels: Record<AnalysisStatus, string> = {
  QUEUED: 'En cola',
  DISPATCHED: 'Enviado a IA',
  RUNNING: 'Analizando',
  SUCCEEDED: 'Completado',
  FAILED: 'Fallido',
};
