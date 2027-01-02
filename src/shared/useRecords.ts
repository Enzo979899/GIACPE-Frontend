import { useCallback, useEffect, useState } from 'react';
import { HttpError, conflictMessage } from './errors.ts';

export function useRecords<T>(load: () => Promise<T>, onExpired: () => void) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let current = true;
    load().then((result) => {
      if (current) setData(result);
    }).catch((failure: unknown) => {
      if (!current) return;
      if (failure instanceof HttpError && failure.status === 401) onExpired();
      else setLoadError(true);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [load, onExpired, revision]);

  const reload = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    setRevision((value) => value + 1);
  }, []);

  async function save<TValue>(
    action: () => Promise<TValue>,
    update: (data: T, value: TValue) => T,
    success: string,
    conflict: string,
  ) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      setData((value) => value === undefined ? value : update(value, result));
      setNotice(success);
      return true;
    } catch (failure) {
      const status = failure instanceof HttpError ? failure.status : undefined;
      if (status === 401) onExpired();
      else if (status === 400) setError(conflictMessage(failure, 'Revisa los datos del formulario.'));
      else if (status === 403) setError('No tienes permiso para realizar esta operación.');
      else if (status === 404) setError(conflictMessage(failure, 'El registro seleccionado ya no está disponible.'));
      else if (status === 409) setError(conflictMessage(failure, conflict));
      else setError('No se pudo guardar el cambio. Inténtalo de nuevo.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { data, loading, loadError, busy, error, notice, reload, save };
}
