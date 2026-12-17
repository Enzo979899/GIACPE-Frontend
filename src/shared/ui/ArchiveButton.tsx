import { useId, useRef } from 'react';
import { Button } from './Button.tsx';

export function ArchiveButton({ label, disabled, onConfirm, action = "archive", blocked, verb }: {
  label: string; disabled: boolean; onConfirm: () => void;
  action?: "archive" | "delete"; blocked?: string; verb?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const deleting = action === "delete";
  const buttonLabel = verb ?? (deleting ? "Eliminar" : "Archivar");
  return <>
    <Button variant="danger" disabled={disabled} aria-label={buttonLabel + ' ' + label}
      onClick={() => dialog.current?.showModal()}>{buttonLabel}</Button>
    <dialog ref={dialog} aria-labelledby={title}
      className="m-auto w-[min(26rem,94vw)] space-y-4 rounded-lg border border-line bg-surface p-5 text-content backdrop:bg-ink/80">
      <h3 id={title}>¿{buttonLabel} {label}?</h3>
      <p>{blocked ?? (deleting ? "Esta acción no se puede deshacer." : "Dejará de aparecer en los listados. Se conservará su historial.")}</p>
      <div className="facility-actions">
        <Button variant="secondary" onClick={() => dialog.current?.close()}>Cancelar</Button>
        {!blocked && <Button variant="danger" disabled={disabled} onClick={() => {
          dialog.current?.close();
          onConfirm();
        }}>{deleting ? "Confirmar eliminación" : "Confirmar archivo"}</Button>}
      </div>
    </dialog>
  </>;
}
