export type CameraInput = {
  technicalReference: string;
  status: 'ACTIVE' | 'INACTIVE';
  zoneId: string | null;
};

export type Camera = CameraInput & { id: string };

export interface CamerasPort {
  list(): Promise<Camera[]>;
  create(input: CameraInput): Promise<Camera>;
  update(id: string, input: CameraInput): Promise<Camera>;
}
