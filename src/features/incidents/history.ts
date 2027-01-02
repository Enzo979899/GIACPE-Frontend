import { detectionLabel, operationalTextEs, priorityLabel } from '../../shared/locale/es.ts';

const actions: Record<string, string> = {
  CASE_ARCHIVED: 'Caso archivado',
  INICIO: 'Inicio',
  ACTUALIZACION: 'Actualización',
  FIN: 'Fin',
  TRACKING_NOTE: 'Nota de seguimiento',
  PERDIDA_DE_COMUNICACION: 'Pérdida de comunicación · Seguimiento incompleto',
  INCIDENT_OPENED: 'Incidencia abierta',
  INCIDENT_ACTIVATED: 'Intervención activada',
  INCIDENT_OFFICER_ASSIGNED: 'Responsable asignado',
  INCIDENT_OFFICER_REASSIGNED: 'Responsable sustituido',
  INCIDENT_OFFICER_REMOVED: 'Asignación retirada',
  INCIDENT_RESOLVED: 'Incidencia resuelta',
  INCIDENT_REPORT_COMPLETED: 'Informe completado',
  RESOLUTION_REQUEST_SUBMITTED: 'Resolución solicitada',
  RESOLUTION_REQUEST_APPROVED: 'Solicitud aprobada',
  RESOLUTION_REQUEST_REJECTED: 'Solicitud rechazada',
  RESOLUTION_REQUEST_CANCELLED: 'Solicitud cancelada',
};

export function actionName(type: string) {
  return Object.hasOwn(actions, type) ? actions[type] : 'Otro evento';
}

const fields = {
  zoneId: 'Zona histórica', detectionType: 'Tipo', reportedPriority: 'Prioridad comunicada', officialPriority: 'Prioridad oficial',
  endReason: 'Motivo de fin', description: 'Descripción', reason: 'Motivo', cause: 'Causa',
  previousOfficerId: 'Responsable anterior', officerId: 'Efectivo', newOfficerId: 'Nuevo responsable',
};

export function historyDetails(details: Record<string, unknown>) {
  return Object.entries(fields).flatMap(([key, label]) => {
    const value = details[key];
    if (typeof value !== 'string' || !value.trim()) return [];
    const localized = key === 'detectionType' ? detectionLabel(value)
      : key === 'reportedPriority' || key === 'officialPriority' ? priorityLabel(value)
      : operationalTextEs(value);
    return [label + ': ' + localized];
  });
}
