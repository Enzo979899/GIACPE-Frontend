import type { CameraInput } from '../cameras/cameras.ts';

export type Position = { targetId: string; x: number; y: number };
export type PlanSummary = { id: string; name: string; enabled: boolean };
export type Plan = {
  plan: PlanSummary;
  cameras: Position[];
};

export function relativePoint(clientX: number, clientY: number, bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>) {
  function fraction(offset: number, size: number) {
    return Math.max(0, Math.min(1, offset / size));
  }
  return { x: fraction(clientX - bounds.left, bounds.width), y: fraction(clientY - bounds.top, bounds.height) };
}

export interface PlansPort {
  createCamera(planId: string, input: CameraInput): Promise<Position>;
  archived(): Promise<PlanSummary[]>;
  restore(id: string): Promise<void>;
  savePosition(planId: string, position: Position): Promise<Position>;
  removePosition(planId: string, cameraId: string): Promise<void>;
  deactivate(planId: string): Promise<void>;
  archivePlan(id: string): Promise<void>;
  activate(id: string): Promise<PlanSummary>;
  list(activeOnly?: boolean): Promise<PlanSummary[]>;
  upload(name: string, image: File): Promise<PlanSummary>;
  details(id: string): Promise<Plan>;
  image(id: string): Promise<Blob>;
}

export function exceedsPixelLimit(width: number, height: number) {
  return width * height > 25_000_000;
}

export function imageError(file: Pick<File, 'type' | 'size'>) {
  if (!file.size) return 'El archivo está vacío.';
  if (!['image/png', 'image/jpeg'].includes(file.type)) return 'Selecciona un PNG o JPEG.';
  if (file.size > 10 * 1024 * 1024) return 'La imagen supera los 10 MB.';
  return '';
}
