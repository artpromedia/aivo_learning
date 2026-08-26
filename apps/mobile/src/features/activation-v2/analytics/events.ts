/**
 * Activation v2 analytics — same code-owned ring pattern as navTelemetry
 * (no network pipeline, crash-breadcrumb + test-assertable). PII policy is
 * structural: the event payload type admits ONLY these keys, so child names,
 * answers, diagnoses, IEP data and free text cannot be captured by
 * construction. Steps/reasons are closed vocabularies.
 */
import type { ActivationStep } from "../state/activationMachine.ts";

export type ActivationEventName =
  | "activation_step_viewed" // {step}
  | "activation_step_completed" // {step, elapsedMs}
  | "activation_consent_granted" // {policyVersion, aiAllowed}
  | "activation_consent_declined" // {stage: "coppa"|"ai"}
  | "activation_consent_reaffirmed" // {policyVersion}
  | "activation_snapshot_answered" // {questionIndex} — never the answer value
  | "activation_snapshot_saved_for_later" // {questionIndex}
  | "activation_preview_result" // {status, waitedMs}
  | "activation_plan_viewed" // {placement: "after_preview"}
  | "activation_plan_resolved" // {plan: "free"|"pro"|"premium", rail, outcome}
  | "activation_handoff_started"
  | "activation_gate_result" // {method: "hold"|"challenge", passed}
  | "activation_first_session_done" // {skipped}
  | "activation_resumed" // {step, source: "cursor"|"projection"}
  | "activation_blocked" // {reason: "offline"|"consent_stale"|"backend"|"auth_expired"}
  | "activation_duplicate_learner"; // {resolution: "existing"|"new"}

/** Closed payload: string|number|boolean only, known keys only. */
export type ActivationEventData = Partial<{
  step: ActivationStep;
  elapsedMs: number;
  policyVersion: string;
  aiAllowed: boolean;
  stage: "coppa" | "ai";
  questionIndex: number;
  status: "ready" | "delayed" | "failed";
  waitedMs: number;
  placement: "after_preview";
  plan: "free" | "pro" | "premium";
  rail: "storekit" | "play" | "none";
  outcome: "confirmed" | "pending" | "cancelled" | "failed" | "unavailable";
  method: "hold" | "challenge";
  passed: boolean;
  skipped: boolean;
  source: "cursor" | "projection";
  reason: "offline" | "consent_stale" | "backend" | "auth_expired";
  resolution: "existing" | "new";
}>;

export interface ActivationEvent {
  name: ActivationEventName;
  data: ActivationEventData;
  at: string;
}

const RING_MAX = 100;
const ring: ActivationEvent[] = [];

/**
 * Optional sink for the first-party funnel pipeline. The ring itself stays
 * pure and node-testable; the app wires this to the product-analytics bridge
 * (analytics/funnelBridge.ts) at mount. A sink that throws is detached — the
 * ring must never depend on the pipeline's health.
 */
let sink: ((e: ActivationEvent) => void) | null = null;
export function setActivationEventSink(fn: ((e: ActivationEvent) => void) | null): void {
  sink = fn;
}

export function emitActivationEvent(name: ActivationEventName, data: ActivationEventData = {}): void {
  const evt: ActivationEvent = { name, data, at: new Date().toISOString() };
  ring.push(evt);
  if (ring.length > RING_MAX) ring.shift();
  if (sink) {
    try {
      sink(evt);
    } catch {
      sink = null; // a broken pipeline never breaks the flow
    }
  }
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    console.log(`[activation] ${name}`, data);
  }
}

export function recentActivationEvents(): readonly ActivationEvent[] {
  return ring;
}

export function _resetActivationEvents(): void {
  ring.length = 0;
}
