export type CameraInput = {
  technicalReference: string;
  status: 'ACTIVE' | 'INACTIVE';
};

export type Camera = CameraInput & { id: string; videoReference: string | null };

export interface CamerasPort {
  list(): Promise<Camera[]>;
  delete(id: string): Promise<void>;
  archive(id: string): Promise<void>;
  changeStatus(id: string, status: Camera['status']): Promise<Camera>;
  create(input: CameraInput): Promise<Camera>;
  configureVideo(id: string, reference: string | null): Promise<Camera>;
  update(id: string, input: CameraInput): Promise<Camera>;
}
