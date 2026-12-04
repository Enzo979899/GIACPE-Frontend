export type Zone = { id: string; name: string; status: 'ACTIVE' | 'INACTIVE' };

export interface ZonesPort {
  list(): Promise<Zone[]>;
  create(name: string): Promise<Zone>;
  rename(id: string, name: string): Promise<Zone>;
  deactivate(id: string): Promise<void>;
}
