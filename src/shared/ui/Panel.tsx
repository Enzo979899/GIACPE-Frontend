import type { ComponentProps } from 'react';

export function Panel({ className = '', ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={`workspace min-w-0 space-y-4 rounded-lg border border-line bg-surface p-5 sm:p-7 ${className}`}
      {...props}
    />
  );
}
