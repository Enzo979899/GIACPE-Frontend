export type Floor = { id: string; name: string; enabled: boolean; planId: string | null };
export type Position = { targetId: string; x: number; y: number };
export type Plan = {
  plan: { id: string; name: string; enabled: boolean; floorId: string | null };
  zones: Position[];
  cameras: Position[];
};

export interface FloorPlansPort {
  list(): Promise<Plan['plan'][]>;
  createFloor(name: string): Promise<Floor>;
  upload(name: string, image: File): Promise<Plan['plan']>;
  publish(floorId: string, planId: string, positionsReviewed: boolean): Promise<Floor>;
  floors(): Promise<Floor[]>;
  details(id: string): Promise<Plan>;
  image(id: string): Promise<Blob>;
}

export function imageError(file: Pick<File, 'type' | 'size'>) {
  if (!file.size) return 'El archivo está vacío.';
  if (!['image/png', 'image/jpeg'].includes(file.type)) return 'Selecciona un PNG o JPEG.';
  if (file.size > 10 * 1024 * 1024) return 'La imagen supera los 10 MB.';
  return '';
}
