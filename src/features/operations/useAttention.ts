import { useCallback, useState } from 'react';
import { usePolling, type Load, type Snapshot } from '../../shared/usePolling.ts';
import type { AttentionPort, Entry, Summary, MarkerGroup } from './activeAttention.ts';

export function useAttention(api: AttentionPort, central: boolean, expire: () => void) {
  const [list, setList] = useState<Snapshot<Entry[]>>({});
  const [summary, setSummary] = useState<Snapshot<Summary>>({});
  const [markers, setMarkers] = useState<Snapshot<MarkerGroup[]>>({});
  const refresh = useCallback((load: Load) =>
    Promise.all([load(api.list, setList), ...(central
      ? [load(api.summary, setSummary), load(api.markers, setMarkers)] : [])]), [api, central]);

  return { list, summary, markers, ...usePolling(refresh, expire) };
}
