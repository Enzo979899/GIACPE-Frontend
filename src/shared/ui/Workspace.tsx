import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button.tsx';

export function WorkspaceHeader({ title, children, refresh, disabled }: {
  title: string; children?: ReactNode; refresh?: () => void; disabled?: boolean;
}) {
  return <div className="flex flex-wrap items-center gap-3">
    <h2 className="mr-auto text-xl">{title}</h2>
    <div className="flex flex-wrap gap-2">
      {refresh && <Button variant="secondary" disabled={disabled} onClick={refresh}>Actualizar</Button>}
      {children}
    </div>
  </div>;
}

export function SummaryFilters({ label, options, value, onChange, disabled, horizontal }: {
  horizontal?: boolean; label: string; options: { id: string; label: string; count?: number }[];
  value: string; onChange: (id: string) => void; disabled?: boolean;
}) {
  return <div role="group" aria-label={label} className={horizontal
    ? 'flex min-w-0 gap-2 overflow-x-auto py-1 whitespace-nowrap [&>button]:flex-none [&>button]:max-w-none [&>button]:outline-offset-[-3px]'
    : 'flex flex-wrap gap-2 max-sm:[&:has(b)>button]:basis-32'}>
    {options.map(option => <button type="button" className="console-mode max-w-full flex-auto px-3 py-2 disabled:opacity-60 sm:flex-none"
      key={option.id} aria-pressed={option.id === value} disabled={disabled} onClick={() => onChange(option.id)}>
      {option.label}{option.count !== undefined && <b className="tabular-nums">{option.count}</b>}
    </button>)}
  </div>;
}

export function StatusBadge({ children, tone = 'neutral' }: {
  children: ReactNode; tone?: 'positive' | 'neutral' | 'warning' | 'danger';
}) {
  const tones = { positive: 'text-mint bg-mint/10', neutral: 'text-muted bg-ink/60',
    warning: 'text-amber-300 bg-amber-300/10', danger: 'text-danger bg-danger/10' };
  return <span className={'inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ' + tones[tone]}>
    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />{children}
  </span>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="grid min-h-28 place-content-center gap-3 px-4 py-6 text-center text-sm text-muted">{children}</div>;
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:flex sm:flex-wrap sm:items-end">{children}</div>;
}

// Keep the list mounted so that navigating back also restores its scroll position.
export function MasterDetail({ list, children, active, back, close, busy, placeholder }: {
  list: ReactNode; children?: ReactNode; active?: string; back: string; close: () => void;
  busy?: boolean; placeholder?: ReactNode;
}) {
  const detail = useRef<HTMLDivElement>(null);
  const directory = useRef<HTMLDivElement>(null);
  const previous = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (active) {
      if (!document.activeElement?.matches('[aria-haspopup="dialog"]')) {
        detail.current?.focus({ preventScroll: true });
      }
      detail.current?.scrollTo(0, 0);
    } else if (previous.current && (document.activeElement === document.body || detail.current?.contains(document.activeElement))) {
      const row = directory.current?.querySelector<HTMLElement>('[data-row="' + CSS.escape(previous.current) + '"]');
      (row ?? directory.current)?.focus();
    }
    previous.current = active;
  }, [active]);
  return <div className="work-grid grid min-w-0 items-start gap-4 md:grid-cols-[minmax(18rem,38%)_minmax(0,1fr)]">
    <div ref={directory} tabIndex={-1} className={'directory ' + (active ? 'hidden md:block' : '')}>{list}</div>
    <div ref={detail} tabIndex={-1} className={'min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5 ' +
      (active ? '' : 'hidden md:block')}>
      {active && back && <button type="button" disabled={busy} className="console-back" onClick={close}>← {back}</button>}
      {children ?? <EmptyState>{placeholder}</EmptyState>}
    </div>
  </div>;
}
