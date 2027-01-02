export const incidentConsulted = 'giacpe:incident-consulted';

export function reportIncidentConsulted(id: string, scope: 'ACTIVE' | 'ARCHIVED') {
  window.dispatchEvent(new CustomEvent(incidentConsulted, { detail: { id, scope } }));
}
