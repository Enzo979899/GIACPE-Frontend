import { useState, type ReactNode } from 'react';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-2 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

export function FileField({ label, accept, disabled, onSelect }: {
  label: string; accept: string; disabled: boolean; onSelect: (file?: File) => void;
}) {
  const [filename, setFilename] = useState('');
  return <Field label={label}>
    <span className="relative flex min-h-11 min-w-0 items-center rounded-md border border-control bg-ink px-3 py-2 text-base font-normal focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-mint has-disabled:opacity-60">
      <span aria-hidden="true" className="truncate">{filename || 'Seleccionar archivo'}</span>
      <input type="file" className="absolute inset-0 cursor-pointer opacity-0" accept={accept}
        required disabled={disabled} onChange={event => {
          const file = event.target.files?.[0];
          setFilename(file?.name ?? '');
          onSelect(file);
        }} />
    </span>
  </Field>;
}
