import { useEffect, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import type { AttentionPort, Entry, Summary, MarkerGroup } from './activeAttention.ts';

const refreshInterval = 15000;

type Snapshot<T> = { data?: T; error?: string; updated?: number };

export function useAttention(api: AttentionPort, central: boolean, expire: () => void) {
  const [list, setList] = useState<Snapshot<Entry[]>>({});
  const [summary, setSummary] = useState<Snapshot<Summary>>({});
  const [markers, setMarkers] = useState<Snapshot<MarkerGroup[]>>({});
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
      await Promise.all([load(api.list, setList), ...(central
        ? [load(api.summary, setSummary), load(api.markers, setMarkers)] : [])]);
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
  }, [api, central, expire, revision]);

  return { list, summary, markers, busy, reload: () => setRevision(n => n + 1) };
}
