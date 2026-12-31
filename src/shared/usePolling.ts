import { useEffect, useState } from 'react';
import { HttpError } from './errors.ts';

const refreshInterval = 15000;

export type Snapshot<T> = { data?: T; error?: string; updated?: number };

export type Load = <T>(request: (signal: AbortSignal) => Promise<T>,
  save: React.Dispatch<React.SetStateAction<Snapshot<T>>>) => Promise<void>;

export function usePolling(run: (load: Load) => Promise<unknown>, expire: () => void) {
  const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current: AbortController | undefined;
    let timer: number;
    async function refresh() {
      if (document.hidden || current) return;
      const controller = new AbortController();
      current = controller;
      setBusy(true);
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
      async function load<T>(request: (s: AbortSignal) => Promise<T>,
        save: React.Dispatch<React.SetStateAction<Snapshot<T>>>) {
        try {
          const data = await request(signal);
          if (!controller.signal.aborted) save({ data, updated: Date.now() });
        } catch (error) {
          if (controller.signal.aborted) return;
          const status = error instanceof HttpError ? error.status : undefined;
          if (status === 401) {
            controller.abort();
            expire();
          } else if (status === 403) save({ error: 'Acceso denegado.' });
          else save(previous => ({ ...previous, error: previous.data
            ? 'Datos desactualizados.' : 'No se pudo cargar.' }));
        }
      }
      await run(load);
      if (controller.signal.aborted) return;
      current = undefined;
      setBusy(false);
      timer = window.setTimeout(refresh, refreshInterval);
    }
    function stop() {
      window.clearTimeout(timer);
      current?.abort();
      current = undefined;
    }
    function visibility() {
      stop();
      if (!document.hidden) void refresh();
    }
    document.addEventListener('visibilitychange', visibility);
    void refresh();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [run, expire, revision]);

  return { busy, reload: () => setRevision(n => n + 1) };
}
