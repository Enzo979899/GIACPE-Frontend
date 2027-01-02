export type Source = 'alerts' | 'incidents';

export const labels = {
  INITIAL_CAPTURE: 'Captura inicial',
  UPDATE_CAPTURE: 'Captura de actualización',
  SELECTED_CLIP: 'Clip seleccionado',
};

export type Evidence = {
  id: string;
  type: keyof typeof labels;
  capturedAt: string;
  contentUrl: string | null;
  suppressedAt: string | null;
};

export interface EvidencePort {
  list(source: Source, id: string, signal: AbortSignal): Promise<Evidence[]>;
  content(source: Source, id: string, evidenceId: string, signal: AbortSignal): Promise<Blob>;
  delete(source: Source, id: string, evidenceId: string, reason?: string): Promise<void>;
}

export function unavailable(entry: Evidence) {
  if (entry.suppressedAt) return 'Evidencia retirada';
  if (!entry.contentUrl) return 'Contenido no disponible';
}
