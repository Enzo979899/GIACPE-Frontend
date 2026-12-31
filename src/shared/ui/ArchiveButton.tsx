import { useState } from 'react';
import { Modal } from './Modal.tsx';
import { Button } from './Button.tsx';

export function ArchiveButton({ label, disabled, onConfirm, action = "archive", blocked, verb }: {
  label: string; disabled: boolean; onConfirm: () => void;
  action?: "archive" | "delete"; blocked?: string; verb?: string;
}) {
  const [open, setOpen] = useState(false);
  const deleting = action === "delete";
  const buttonLabel = verb ?? (deleting ? "Eliminar" : "Archivar");
  return <>
    <Button variant="danger" disabled={disabled} aria-label={buttonLabel + ' ' + label}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>{buttonLabel}</Button>
    {open && <Modal title={'¿' + buttonLabel + ' ' + label + '?'} close={() => setOpen(false)}>
      <p>{blocked ?? (deleting ? "Esta acción no se puede deshacer." : "Dejará de aparecer en los listados. Se conservará su historial.")}</p>
      <div className="facility-actions">
        {!blocked && <Button variant="danger" disabled={disabled} onClick={() => {
          setOpen(false);
          onConfirm();
        }}>{deleting ? "Confirmar eliminación" : "Confirmar archivo"}</Button>}
      </div>
    </Modal>}
  </>;
}
