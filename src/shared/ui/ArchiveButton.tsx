import { useId, useRef } from 'react';
import { Button } from './Button.tsx';

export function ArchiveButton({ label, disabled, onConfirm }: {
  label: string; disabled: boolean; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return <>
    <Button variant="danger" disabled={disabled} aria-label={'Archivar ' + label}
      onClick={() => dialog.current?.showModal()}>Archivar</Button>
    <dialog ref={dialog} aria-labelledby={title}
      className="m-auto w-[min(26rem,94vw)] space-y-4 rounded-lg border border-line bg-surface p-5 text-content backdrop:bg-ink/80">
      <h3 id={title}>¿Archivar {label}?</h3>
      <p>Dejará de aparecer en los listados. Se conservará su historial.</p>
      <div className="facility-actions">
        <Button variant="secondary" onClick={() => dialog.current?.close()}>Cancelar</Button>
        <Button variant="danger" disabled={disabled} onClick={() => {
          dialog.current?.close();
          onConfirm();
        }}>Confirmar archivo</Button>
      </div>
    </dialog>
  </>;
}
