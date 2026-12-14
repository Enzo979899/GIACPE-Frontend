export type Floor = { id: string; name: string; enabled: boolean; planId: string | null };
export type Position = { targetId: string; x: number; y: number };
export type Plan = {
  plan: { id: string; name: string; enabled: boolean; floorId: string | null };
  zones: Position[];
  cameras: Position[];
};

export interface FloorPlansPort {
  floors(): Promise<Floor[]>;
  details(id: string): Promise<Plan>;
  image(id: string): Promise<Blob>;
}
