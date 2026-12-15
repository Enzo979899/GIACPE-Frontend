export type Notice = {
  id: string;
  description: string;
  occurredAt: string;
  readStatus: 'PENDING' | 'READ';
};

export interface NotificationPort {
  inbox(signal: AbortSignal): Promise<Notice[]>;
  markRead(id: string): Promise<void>;
}
