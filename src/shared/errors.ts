export class HttpError extends Error {
  readonly status: number;
  readonly detail?: string;

  constructor(status: number, detail?: string) {
    super(`Error HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

const conflicts = new Map([
  ['Disable the plan before archiving the floor', 'Desactiva el plano antes de archivar la planta.'],
  ['Reassign the field officers before archiving the floor', 'Reasigna a los efectivos o retira su asignación antes de archivar la planta.'],
  ['Disable the plan before archiving it', 'Desactiva el plano antes de archivarlo.'],
  ['Only unassigned plans can be loaded onto another floor', 'El plano ya está asociado a otra planta.'],
  ['Review the replacement plan positions before publishing', 'Revisa las posiciones antes de sustituir el plano.'],
  ['The current plan has active cameras', 'Desactiva las cámaras del plano actual antes de sustituirlo.'],
  ['A camera is already positioned on another enabled plan', 'Hay una cámara situada en otro plano activo.'],
  ['The camera has active detection tracking', 'La cámara tiene un seguimiento de detección activo. Espera a que termine.'],
  ['The last active global administrator must retain access', 'Debe quedar al menos un administrador global activo.'],
  ['Only activated accounts can change access', 'Solo se puede modificar el acceso de cuentas activadas.'],
]);

export function conflictMessage(error: unknown, fallback: string) {
  return error instanceof HttpError && error.detail ? conflicts.get(error.detail) ?? fallback : fallback;
}
