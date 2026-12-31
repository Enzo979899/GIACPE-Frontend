export const roles = ['FIELD_OFFICER', 'MANAGER', 'GLOBAL_ADMIN'] as const;
export type Role = typeof roles[number];
export type Access = { role: Role; enabled: boolean };
export type NewUser = { name: string; email: string; role: Role };
export type User = NewUser & Access & { id: string; activationStatus: 'PENDING' | 'ACTIVATED' };
export type Invitation = { userId: string; activationUrl: string; expiresAt: string };

export interface UsersPort {
  archive(id: string): Promise<void>;
  list(): Promise<User[]>;
  changeAccess(id: string, access: Access): Promise<void>;
  preauthorize(user: NewUser): Promise<Invitation>;
  renew(id: string): Promise<Invitation>;
}

export type FieldOfficerOption = { id: string; name: string; floorId: string | null };

export interface FloorAssignmentsPort {
  listOfficers(): Promise<FieldOfficerOption[]>;
  get(officerId: string): Promise<string | null>;
  assign(officerId: string, floorId: string): Promise<void>;
  remove(officerId: string): Promise<void>;
}
