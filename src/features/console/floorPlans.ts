export type Floor = { id: string; name: string; enabled: boolean; planId: string | null };
export type Position = { targetId: string; x: number; y: number };
export type Plan = {
  plan: { id: string; name: string; enabled: boolean; floorId: string | null };
  cameras: Position[];
};

export function relativePoint(clientX: number, clientY: number, bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>) {
  function fraction(offset: number, size: number) {
    return Math.max(0, Math.min(1, offset / size));
  }
  return { x: fraction(clientX - bounds.left, bounds.width), y: fraction(clientY - bounds.top, bounds.height) };
}

export interface FloorPlansPort {
  createCamera(planId: string, input: import('../cameras/cameras.ts').CameraInput): Promise<Position>;
  archived(): Promise<Plan['plan'][]>;
  restore(id: string): Promise<void>;
  savePosition(planId: string, position: Position): Promise<Position>;
  removePosition(planId: string, cameraId: string): Promise<void>;
  deactivate(floorId: string): Promise<void>;
  deleteFloor(id: string): Promise<void>;
  archivePlan(id: string): Promise<void>;
  list(): Promise<Plan['plan'][]>;
  createFloor(name: string): Promise<Floor>;
  upload(name: string, image: File): Promise<Plan['plan']>;
  publish(floorId: string, planId: string, positionsReviewed: boolean): Promise<Floor>;
  floors(activeOnly?: boolean): Promise<Floor[]>;
  details(id: string): Promise<Plan>;
  image(id: string): Promise<Blob>;
}

export function imageError(file: Pick<File, 'type' | 'size'>) {
  if (!file.size) return 'El archivo está vacío.';
  if (!['image/png', 'image/jpeg'].includes(file.type)) return 'Selecciona un PNG o JPEG.';
  if (file.size > 10 * 1024 * 1024) return 'La imagen supera los 10 MB.';
  return '';
}
