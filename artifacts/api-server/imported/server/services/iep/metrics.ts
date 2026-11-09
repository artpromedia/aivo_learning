/**
 * IEP lifecycle metrics (ADR 0010, Phase 17). Same zero-dependency
 * counter/histogram shape as core/observability.ts — an in-process registry
 * surfaced via getIepMetrics (health/ops surfaces) that a Prometheus/OTel
 * exporter can lift without code changes. Fed best-effort from the lifecycle
 * event spine (one durable-free subscriber; metrics never affect the domain
 * path) plus direct bumps on generation attempts.
 */
import { subscribe } from "../../events/bus";
import { EVENTS, type AivoEvent } from "../../events/types";

interface IepMetrics {
  readinessTransitions: number;
  evidenceReadyEvents: number;
  generationAttempts: number;
  generationSuccesses: number;
  generationFailures: number;
  generationTotalLatencyMs: number;
  draftValidationFailures: number;
  lifecycleTransitions: Record<string, number>; // "from→to"
  approvalsRecorded: number;
  consentsRecorded: number;
  signaturesCaptured: number;
  activations: number;
  recommendationsCreated: number;
  recommendationsDecided: Record<string, number>; // by decision
  recommendationsApplied: number;
  recommendationsExpired: number;
  amendmentsApplied: number;
  accessPlanRebuilds: number;
  tasksCreated: number;
  sagaFailures: number;
  notificationFailures: number;
  authorizationDenials: number;
}

const zero = (): IepMetrics => ({
  readinessTransitions: 0,
  evidenceReadyEvents: 0,
  generationAttempts: 0,
  generationSuccesses: 0,
  generationFailures: 0,
  generationTotalLatencyMs: 0,
  draftValidationFailures: 0,
  lifecycleTransitions: {},
  approvalsRecorded: 0,
  consentsRecorded: 0,
  signaturesCaptured: 0,
  activations: 0,
  recommendationsCreated: 0,
  recommendationsDecided: {},
  recommendationsApplied: 0,
  recommendationsExpired: 0,
  amendmentsApplied: 0,
  accessPlanRebuilds: 0,
  tasksCreated: 0,
  sagaFailures: 0,
  notificationFailures: 0,
  authorizationDenials: 0,
});

let metrics = zero();

export function getIepMetrics(): IepMetrics & { avgGenerationLatencyMs: number } {
  const successes = Math.max(metrics.generationSuccesses, 1);
  return { ...metrics, avgGenerationLatencyMs: Math.round(metrics.generationTotalLatencyMs / successes) };
}

export function _resetIepMetrics(): void {
  metrics = zero();
}

/** Direct bumps for paths that carry data events don't (latency, validation, denials). */
export function bumpIepMetric(
  key: "generationAttempts" | "draftValidationFailures" | "sagaFailures" | "notificationFailures" | "authorizationDenials",
  by = 1,
): void {
  metrics[key] += by;
}

export function recordGenerationOutcome(ok: boolean, latencyMs: number): void {
  if (ok) {
    metrics.generationSuccesses += 1;
    metrics.generationTotalLatencyMs += latencyMs;
  } else {
    metrics.generationFailures += 1;
  }
}

let registered = false;

/** Wire the metric taps into the event spine. Plain subscribers — never durable, never throwing. */
export function registerIepMetrics(): void {
  if (registered) return;
  registered = true;
  const tap = (fn: (event: AivoEvent) => void) => async (_db: unknown, event: AivoEvent) => {
    try {
      fn(event);
    } catch {
      /* metrics never break the domain path */
    }
  };
  subscribe(EVENTS.IEP_LIFECYCLE_TRANSITIONED, tap((e) => {
    const p = e.payload as { from?: string; to?: string };
    const key = `${p.from}→${p.to}`;
    metrics.lifecycleTransitions[key] = (metrics.lifecycleTransitions[key] ?? 0) + 1;
    if (p.to === "ready_for_generation" || p.to === "evidence_collecting") metrics.readinessTransitions += 1;
  }));
  subscribe(EVENTS.IEP_EVIDENCE_READY, tap(() => { metrics.evidenceReadyEvents += 1; }));
  subscribe(EVENTS.IEP_GENERATION_STARTED, tap(() => { metrics.generationAttempts += 1; }));
  subscribe(EVENTS.IEP_APPROVAL_RECORDED, tap(() => { metrics.approvalsRecorded += 1; }));
  subscribe(EVENTS.IEP_CONSENT_RECORDED, tap(() => { metrics.consentsRecorded += 1; }));
  subscribe(EVENTS.IEP_SIGNATURE_SIGNED, tap(() => { metrics.signaturesCaptured += 1; }));
  subscribe(EVENTS.IEP_ACTIVATED, tap(() => { metrics.activations += 1; }));
  subscribe(EVENTS.IEP_RECOMMENDATION_CREATED, tap(() => { metrics.recommendationsCreated += 1; }));
  subscribe(EVENTS.IEP_RECOMMENDATION_DECIDED, tap((e) => {
    const decision = String((e.payload as { decision?: string }).decision ?? "unknown");
    metrics.recommendationsDecided[decision] = (metrics.recommendationsDecided[decision] ?? 0) + 1;
  }));
  subscribe(EVENTS.IEP_RECOMMENDATION_APPLIED, tap(() => { metrics.recommendationsApplied += 1; }));
  subscribe(EVENTS.IEP_RECOMMENDATION_EXPIRED, tap(() => { metrics.recommendationsExpired += 1; }));
  subscribe(EVENTS.IEP_AMENDMENT_APPLIED, tap(() => { metrics.amendmentsApplied += 1; }));
  subscribe(EVENTS.IEP_ACCESS_PLAN_REBUILT, tap(() => { metrics.accessPlanRebuilds += 1; }));
  subscribe(EVENTS.IEP_TASK_CREATED, tap(() => { metrics.tasksCreated += 1; }));
}
