import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button.tsx';

export function Modal({ title, children, close, wide = false }: {
  title: string; children: ReactNode; close: () => void; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const outside = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <dialog ref={ref} aria-labelledby={titleId}
      className={'m-auto w-[94vw] max-h-[85dvh] rounded-xl border border-line bg-surface text-content wrap-anywhere backdrop:bg-ink/80 ' +
        (wide ? 'max-w-4xl' : 'max-w-lg')}
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); close(); }}
      onPointerDown={event => { outside.current = event.target === event.currentTarget; }}
      onClick={event => {
        event.stopPropagation();
        if (outside.current && event.target === event.currentTarget) close();
      }}>
      <div className="flex max-h-[84dvh] flex-col">
        <header className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <h2 id={titleId} className="my-auto">{title}</h2>
          <Button variant="secondary" aria-label="Cerrar" className="shrink-0 px-2!" onClick={close}>
            <svg aria-hidden="true" className="size-5 stroke-current" viewBox="0 0 24 24" strokeWidth="2">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </Button>
        </header>
        <div className="space-y-4 overflow-y-auto overscroll-contain px-5 pt-2 pb-5">{children}</div>
      </div>
    </dialog>, document.body);
}
