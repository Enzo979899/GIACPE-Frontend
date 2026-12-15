import { readJson, write } from '../../shared/http/client.ts';
import type { Notice, NotificationPort } from './notifications.ts';

const path = '/api/notifications';

export const notificationApi: NotificationPort = {
  inbox: signal => readJson<Notice[]>(path, signal),
  markRead: id => write('PUT', path + '/' + encodeURIComponent(id) + '/read'),
};
