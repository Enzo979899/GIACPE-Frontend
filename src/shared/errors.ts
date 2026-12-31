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
  ['Disable the plan before deleting the floor', 'Desactiva el plano antes de eliminar la planta.'],
  ['Reassign the field officers before deleting the floor', 'Reasigna a los efectivos o retira su asignación antes de eliminar la planta.'],
  ['Disable the plan before archiving it', 'Desactiva el plano antes de archivarlo.'],
  ['Only unassigned plans can be loaded onto another floor', 'El plano ya está asociado a otra planta.'],
  ['Review the replacement plan positions before publishing', 'Revisa las posiciones antes de sustituir el plano.'],
  ['The current plan has active cameras', 'Desactiva las cámaras del plano actual antes de sustituirlo.'],
  ['A camera is already positioned on another enabled plan', 'Hay una cámara situada en otro plano activo.'],
  ['Disable the assigned plans before deleting the camera', 'Desactiva los planos a los que está asignada antes de eliminar la cámara.'],
  ['Deactivate the camera and end active tracking before deleting it', 'Desactiva la cámara y espera a que termine el seguimiento antes de eliminarla.'],
  ['Cameras with operational history must be archived', 'La cámara tiene historial operativo y solo se puede archivar.'],
  ['The camera has active detection tracking', 'La cámara tiene un seguimiento de detección activo. Espera a que termine.'],
  ['The last active global administrator must retain access', 'Debe quedar al menos un administrador global activo.'],
  ['Only activated accounts can change access', 'Solo se puede modificar el acceso de cuentas activadas.'],
]);

export function conflictMessage(error: unknown, fallback: string) {
  return error instanceof HttpError && error.detail ? conflicts.get(error.detail) ?? fallback : fallback;
}
