import { useEffect, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import type { Floor, FloorPlansPort, Plan } from './floorPlans.ts';

type View = { floor: Floor; plan?: Plan | null; failed?: boolean };

async function published(api: FloorPlansPort, floor: Floor) {
  if (!floor.planId) return null;
  const data = await api.details(floor.planId);
  return data.plan.enabled && data.plan.floorId === floor.id && data.plan.id === floor.planId ? data : null;
}

export function useFloorPlan(api: FloorPlansPort, floors: Floor[] | undefined, target: string | undefined,
  onExpired: () => void) {
  const [view, setView] = useState<View>();
  const floor = floors?.find(item => item === view?.floor) ?? floors?.[0];
  const current = view?.floor === floor ? view : undefined;
  const plan = current?.plan;
  const failed = !!current?.failed;

  useEffect(() => {
    if (!floor || failed || plan !== undefined) return;
    let cancelled = false;
    published(api, floor).then(result => {
      if (!cancelled) setView({ floor, plan: result });
    }).catch(error => {
      if (cancelled) return;
      if (error instanceof HttpError && error.status === 401) onExpired();
      else setView({ floor, failed: true });
    });
    return () => { cancelled = true; };
  }, [api, floor, failed, plan, onExpired]);

  useEffect(() => {
    if (!target || !floors || (!failed && plan === undefined) || plan?.cameras.some(c => c.targetId === target)) return;
    let cancelled = false;
    async function locate(candidates: Floor[]) {
      for (const candidate of candidates) {
        if (candidate === floor) continue;
        try {
          const result = await published(api, candidate);
          if (cancelled) return;
          if (result?.cameras.some(c => c.targetId === target)) {
            setView({ floor: candidate, plan: result });
            return;
          }
        } catch (error) {
          if (cancelled) return;
          if (error instanceof HttpError && error.status === 401) return onExpired();
        }
      }
    }
    void locate(floors);
    return () => { cancelled = true; };
  }, [api, floors, floor, target, failed, plan, onExpired]);

  return { floor, plan, failed, pending: !!floor && !failed && plan === undefined,
    selectFloor: (next: Floor) => setView({ floor: next }) };
}
