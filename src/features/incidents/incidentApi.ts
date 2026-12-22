import type { HumanReport } from './report.ts';
import { readJson, write } from '../../shared/http/client.ts';
import { floorAssignmentsApi } from '../users/floorAssignmentsApi.ts';
import type { Incident, IncidentPort } from './incidents.ts';

const path = (id: string) => '/api/incidents/' + encodeURIComponent(id);

export const incidentApi: IncidentPort = {
  report: id => readJson<HumanReport>(path(id) + '/report'),
  deleteHuman: id => write<HumanReport>('DELETE', path(id) + '/report/human'),
  deleteAutomatic: id => write<HumanReport>('DELETE', path(id) + '/report/automatic'),
  completeReport: (id, content) => write<HumanReport>('PUT', path(id) + '/report', { content }),
  resolve(id, command) {
    const requests = path(id) + '/resolution-requests';
    switch (command.action) {
      case 'submit': return write('POST', requests, { description: command.description, reason: command.reason });
      case 'exceptional': return write('POST', path(id) + '/exceptional-closure', { reason: command.reason });
      case 'approval': return write('POST', requests + '/' + encodeURIComponent(command.requestId) + '/approval');
      case 'rejection': return write('POST', requests + '/' + encodeURIComponent(command.requestId) + '/rejection',
        { reason: command.reason });
    }
  },
  history: id => readJson(path(id) + '/history'),
  detail: id => readJson<Incident>(path(id)),
  officers: floorAssignmentsApi.listOfficers,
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
