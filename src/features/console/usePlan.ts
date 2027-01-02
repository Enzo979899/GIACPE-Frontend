import { useEffect, useState } from 'react';
import { HttpError } from '../../shared/errors.ts';
import type { PlanSummary, PlansPort, Plan } from './plans.ts';

type View = { summary: PlanSummary; plan?: Plan | null; failed?: boolean };

async function published(api: PlansPort, summary: PlanSummary) {
  const data = await api.details(summary.id);
  return data.plan.enabled && data.plan.id === summary.id ? data : null;
}

export function usePlan(api: PlansPort, publishedPlans: PlanSummary[] | undefined, target: string | undefined,
  onExpired: () => void) {
  const [view, setView] = useState<View>();
  const summary = publishedPlans?.find(item => item.id === view?.summary.id) ?? publishedPlans?.[0];
  const current = view?.summary.id === summary?.id ? view : undefined;
  const plan = current?.plan;
  const failed = !!current?.failed;

  useEffect(() => {
    if (!summary || (current?.summary === summary && (failed || plan !== undefined))) return;
    let cancelled = false;
    published(api, summary).then(result => {
      if (!cancelled) setView({ summary, plan: result });
    }).catch(error => {
      if (cancelled) return;
      if (error instanceof HttpError && error.status === 401) onExpired();
      else setView({ summary, failed: true });
    });
    return () => { cancelled = true; };
  }, [api, summary, current, failed, plan, onExpired]);

  useEffect(() => {
    if (!target || !publishedPlans || (!failed && plan === undefined) || plan?.cameras.some(c => c.targetId === target)) return;
    let cancelled = false;
    async function locate(candidates: PlanSummary[]) {
      for (const candidate of candidates) {
        if (candidate === summary) continue;
        try {
          const result = await published(api, candidate);
          if (cancelled) return;
          if (result?.cameras.some(c => c.targetId === target)) {
            setView({ summary: candidate, plan: result });
            return;
          }
        } catch (error) {
          if (cancelled) return;
          if (error instanceof HttpError && error.status === 401) return onExpired();
        }
      }
    }
    void locate(publishedPlans);
    return () => { cancelled = true; };
  }, [api, publishedPlans, summary, target, failed, plan, onExpired]);

  return { summary, plan, failed, pending: !!summary && !failed && plan === undefined,
    selectPlan: (next: PlanSummary) => setView({ summary: next }) };
}
