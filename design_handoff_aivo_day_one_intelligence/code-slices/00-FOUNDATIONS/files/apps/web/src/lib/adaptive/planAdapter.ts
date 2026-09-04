// Typed adapter for the learner plan surface. Learner identity is resolved
// server-side from the session — this client never carries learner ids.
// Missing endpoints surface as typed 'unavailable' states (never mock success).
import type { SourceEnvelope, MutationResult } from '@aivo/adaptive-states';
import type { TodayPlanVM, ReviewCheckVM, ReviewOutcome } from '@aivo/adaptive-states/src/view-models';

const PLAN_URL = '/api/learn/plan/today';
const REVIEW_URL = '/api/learn/retention/checks';

function opId(): string {
  return globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'op-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

async function getEnvelope<T>(url: string): Promise<SourceEnvelope<T>> {
  try {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (res.status === 404 || res.status === 501) {
      return { state: 'unavailable', data: null, reason: 'endpoint-missing' };
    }
    if (res.status === 401 || res.status === 403) {
      return { state: 'unavailable', data: null, reason: 'not-authorized' };
    }
    if (!res.ok) return { state: 'degraded', data: null, reason: 'http-' + res.status };
    const body = (await res.json()) as SourceEnvelope<T>;
    return { state: body.state ?? 'live', data: body.data ?? null, asOf: body.asOf, reason: body.reason };
  } catch {
    return { state: 'unavailable', data: null, reason: 'network' };
  }
}

async function postMutation<T>(url: string, payload: unknown): Promise<MutationResult<T>> {
  const id = opId();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': id },
      body: JSON.stringify(payload),
    });
    if (res.status === 404 || res.status === 501) return { ok: false, state: 'unavailable', reason: 'endpoint-missing' };
    if (res.status === 409) return { ok: false, state: 'conflict', reason: 'stale-or-replayed' };
    if (!res.ok) return { ok: false, state: 'degraded', reason: 'http-' + res.status };
    const body = await res.json();
    return { ok: true, receipt: body.receipt, data: body.data };
  } catch {
    return { ok: false, state: 'unavailable', reason: 'network' };
  }
}

export const fetchTodayPlan = () => getEnvelope<TodayPlanVM>(PLAN_URL);
export const startPlanItem = (planId: string, itemId: string) =>
  postMutation(PLAN_URL + '/items/' + itemId + '/start', { planId });
export const choosePlanOption = (planId: string, itemId: string, choiceId: string) =>
  postMutation(PLAN_URL + '/items/' + itemId + '/choose', { planId, choiceId });

export const fetchReviewCheck = (checkId: string) => getEnvelope<ReviewCheckVM>(REVIEW_URL + '/' + checkId);
export const submitReviewOutcome = (checkId: string, choiceId: string, outcome: ReviewOutcome) =>
  postMutation(REVIEW_URL + '/' + checkId + '/respond', { choiceId, outcome });
