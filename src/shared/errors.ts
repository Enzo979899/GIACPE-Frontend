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
  ['Disable the plan before archiving it', 'Desactiva el plano antes de archivarlo.'],
  ['Reassign the field officers before archiving the plan', 'Reasigna a los efectivos o retira sus asignaciones antes de archivar el plano.'],
  ['Disable the plan before removing a camera', 'Desactiva el plano antes de retirar una cámara.'],
  ['A camera is already positioned on another enabled plan', 'Hay una cámara en otro plano activo. Desactiva ese plano o retira la posición de este antes de activarlo.'],
  ['The camera is already positioned on another enabled plan', 'La cámara ya está en otro plano activo. Desactiva uno de los planos antes de situarla.'],
  ['The camera is already positioned on another plan', 'Esta cámara ya está vinculada a otro plano. Retira primero su posición en el plano de origen.'],
  ['The camera cannot be deleted while it is referenced by active data', 'La cámara está en uso. Finaliza las operaciones activas antes de eliminarla.'],
  ['Only active field officers can be assigned to a plan', 'Solo puedes asignar planos a efectivos activos. Actualiza la lista.'],
  ['Only field officers can be assigned to a plan', 'Selecciona un efectivo de campo para asignarle un plano.'],
  ['Plan not found', 'El plano ya no está disponible. Actualiza los datos.'],
  ['Disable the assigned plans before deleting the camera', 'Desactiva los planos a los que está asignada antes de eliminar la cámara.'],
  ['Deactivate the camera and end active tracking before deleting it', 'Desactiva la cámara y espera a que termine el seguimiento antes de eliminarla.'],
  ['The camera has active detection tracking', 'La cámara tiene un seguimiento de detección activo. Espera a que termine.'],
  ['The last active global administrator must retain access', 'Debe quedar al menos un administrador global activo.'],
  ['Only activated accounts can change access', 'Solo se puede modificar el acceso de cuentas activadas.'],
]);

export function conflictMessage(error: unknown, fallback: string) {
  return error instanceof HttpError && error.detail ? conflicts.get(error.detail) ?? fallback : fallback;
}
