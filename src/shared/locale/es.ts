const detections: Record<string, string> = {
  GUN: 'Arma', SMOKE: 'Humo', FIRE: 'Fuego', FALL: 'Caída', ASSAULT: 'Agresión',
  INTRUSION: 'Intrusión', MOTION: 'Movimiento', WEAPON: 'Arma', PISTOL: 'Pistola',
};

const priorities: Record<string, string> = { HIGH: 'alta', MEDIUM: 'media', LOW: 'baja' };
const endReasons: Record<string, string> = {
  ABSENCE: 'ausencia de detecciones', END_OF_VIDEO: 'fin del vídeo', INTERRUPTION: 'interrupción',
};

export function detectionLabel(value: string): string {
  const key = value.trim().toUpperCase();
  return detections[key] ?? (/^[A-Z_]+$/.test(key) ? 'Otra detección' : value);
}

export function priorityLabel(value: string): string {
  return priorities[value.trim().toUpperCase()] ?? value;
}

export function detectionCode(value: string): string {
  const normalized = value.trim().toLocaleUpperCase('es-ES');
  if (['PISTOLA', 'ARMA DE FUEGO', 'RIFLE'].includes(normalized)) return 'GUN';
  return Object.entries(detections).find(([, label]) => label.toLocaleUpperCase('es-ES') === normalized)?.[0]
    ?? value.trim().toUpperCase();
}

export function aiReportEs(value: string): string {
  const translated = value
    .replace(/TIPOS_CONFIRMADOS|TIPOS CONFIRMADOS/gi, 'Tipos confirmados')
    .replace(/MOMENTO_INICIO_APROXIMADO|MOMENTO INICIO APROXIMADO/gi, 'Momento de inicio aproximado')
    .replace(/SIN_INDICIOS|SIN INDICIOS/gi, 'Sin indicios')
    .replace(/POSIBLE_INCIDENTE|POSIBLE INCIDENTE/gi, 'Posible incidencia')
    .replace(/\bINDETERMINADO\b/gi, 'Indeterminado')
    .replace(/\b(GUN|SMOKE|FIRE|FALL|ASSAULT|INTRUSION|MOTION)\b/gi,
      code => detectionLabel(code));
  return translated.split('\n').map(line => {
    if (!/\b(the|there|with|without|person|people|shows|appears|is|are|has|have)\b/i.test(line)) return line;
    const heading = /^(SITUACIÓN GENERAL|ACTIVIDAD PRINCIPAL|INDICIOS DE INCIDENTE|JUSTIFICACIÓN):/i.exec(line);
    return (heading ? heading[0] + ' ' : '') + 'Descripción anterior no disponible en español.';
  }).join('\n');
}

export function operationalTextEs(value: string): string {
  const text = value.trim();
  if (endReasons[text]) return endReasons[text];
  const alert = /^New alert: (\S+) \((HIGH|MEDIUM|LOW)\)$/.exec(text);
  if (alert) return `Nueva alerta: ${detectionLabel(alert[1])} (prioridad ${priorityLabel(alert[2])})`;
  const update = /^(Historical update: |Active situation: )maximum priority increased from (HIGH|MEDIUM|LOW) to (HIGH|MEDIUM|LOW)$/.exec(text);
  if (update) return `${update[1] === 'Historical update: ' ? 'Actualización histórica' : 'Situación activa'}: la prioridad máxima subió de ${priorityLabel(update[2])} a ${priorityLabel(update[3])}`;
  const detection = /^Detection updated: (\S+)(?: \(maximum priority increased from (HIGH|MEDIUM|LOW) to (HIGH|MEDIUM|LOW)\))?$/.exec(text);
  if (detection) return `Detección actualizada: ${detectionLabel(detection[1])}${detection[2] ? ` (prioridad máxima de ${priorityLabel(detection[2])} a ${priorityLabel(detection[3])})` : ''}`;
  const ended = /^(Recovered tracking end: |Detection tracking ended: )(\S+)$/.exec(text);
  if (ended) return `${ended[1].startsWith('Recovered') ? 'Fin del seguimiento recuperado' : 'Seguimiento de detección finalizado'}: ${endReasons[ended[2]] ?? 'motivo no catalogado'}`;
  const resolution = /^Resolution request for incident (.+) \((APPROVED|REJECTED|CANCELLED)\)$/.exec(text);
  if (resolution) return `Solicitud de resolución de la incidencia ${resolution[1]} (${({ APPROVED: 'aprobada', REJECTED: 'rechazada', CANCELLED: 'cancelada' } as Record<string, string>)[resolution[2]]})`;
  const submitted = /^A resolution request was submitted for incident (.+)$/.exec(text);
  if (submitted) return `Se solicitó resolver la incidencia ${submitted[1]}`;
  if (text.startsWith('Communication lost for camera ')) {
    const parts = /^Communication lost for camera (.+), situation (.+)\. Tracking incomplete\. Cause: (.+)$/.exec(text);
    if (parts) return `Comunicación perdida con la cámara ${parts[1]}, situación ${parts[2]}. Seguimiento incompleto. Causa: ${parts[3] === 'unknown' ? 'desconocida' : parts[3]}`;
  }
  const exact: Record<string, string> = {
    'Detection tracking started': 'Seguimiento de detección iniciado',
    'You were assigned as the responsible officer': 'Se te asignó como responsable',
    'You are no longer the responsible officer': 'Ya no eres el responsable',
    'You are now the responsible officer': 'Ahora eres el responsable',
    'You were removed as the responsible officer': 'Se retiró tu asignación como responsable',
    'Active incident has no responsible officer after the officer lost field access': 'La incidencia activa se ha quedado sin responsable al retirarse el acceso del efectivo',
    'Responsible officer lost field access': 'El responsable perdió el acceso de campo',
    'Responsible officer reassigned': 'Responsable reasignado',
    'Responsible officer removed': 'Responsable retirado',
    'Connection lost': 'Conexión perdida',
  };
  return exact[text] ?? text;
}
