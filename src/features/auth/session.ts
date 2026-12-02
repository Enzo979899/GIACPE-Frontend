export type Credentials = { email: string; password: string };
export type Session = { email: string; roles: string[] };

export interface SessionPort {
  current(): Promise<Session | null>;
  signIn(credentials: Credentials): Promise<void>;
  signOut(): Promise<void>;
}
