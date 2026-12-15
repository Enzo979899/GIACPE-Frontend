import { readJson, write } from '../../shared/http/client.ts';
import { primaryZonesApi } from '../users/primaryZonesApi.ts';
import type { Incident, IncidentPort } from './incidents.ts';

const path = (id: string) => '/api/incidents/' + encodeURIComponent(id);

export const incidentApi: IncidentPort = {
  history: id => readJson(path(id) + '/history'),
  detail: id => readJson<Incident>(path(id)),
  officers: primaryZonesApi.listOfficers,
  change(id, change) {
    const assignment = path(id) + '/assignment';
    switch (change.action) {
      case 'activate': return write<Incident>('POST', path(id) + '/activation');
      case 'remove': return write<Incident>('DELETE', assignment);
      default: return write<Incident>(change.action === 'assign' ? 'POST' : 'PUT', assignment,
        { officerId: change.officerId });
    }
  },
};
