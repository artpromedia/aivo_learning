/**
 * Onboarding baseline routing + start-error mapping (ADR 0014, board 1c/1e).
 *
 * Pure decision functions shared by the parent-assessment page, the NEW
 * contributor step (/onboarding/contributors) and the adaptive baseline
 * runner — the topology probe used to live inline in the assessment page and
 * would otherwise be copy-pasted into the contributor step.
 */
import {
  ADULT_BASELINE_UNSUPPORTED,
  BASELINE_ACCESS_CONTEXT_UNAVAILABLE,
  BASELINE_BANK_INSUFFICIENT,
  BASELINE_BANK_UNAVAILABLE,
  BASELINE_PREREQUISITES_INCOMPLETE,
} from "@/lib/api/baseline-new";
import { learnerNameParam } from "@/lib/onboarding/learner-name";

export interface BaselineConfigProbe {
  adaptive?: boolean;
  allowLegacy?: boolean;
}

/**
 * Topology-aware baseline target (unchanged semantics from the assessment
 * page): adaptive by default; the legacy local quiz only where the server
 * explicitly allows it. When the legacy quiz is not allowed, always route to
 * the adaptive runner — a misconfigured assessment-svc surfaces an honest
 * error card instead of silently downgrading the baseline.
 */
export function baselineTargetPath(probe: BaselineConfigProbe | null): "/onboarding/baseline-adaptive" | "/onboarding/baseline" {
  const adaptive = probe?.adaptive !== false;
  const allowLegacy = probe?.allowLegacy !== false;
  return adaptive || !allowLegacy ? "/onboarding/baseline-adaptive" : "/onboarding/baseline";
}

/** Fetch the server-resolved baseline config; probe failure keeps the adaptive default. */
export async function resolveBaselineTarget(
  fetchImpl: typeof fetch = fetch,
): Promise<"/onboarding/baseline-adaptive" | "/onboarding/baseline"> {
  let probe: BaselineConfigProbe | null = null;
  try {
    const res = await fetchImpl("/api/onboarding/baseline-config", { headers: { accept: "application/json" } });
    const json = (await res.json()) as { data?: BaselineConfigProbe };
    probe = json?.data ?? null;
  } catch {
    probe = null; // probe unreachable → keep the adaptive default
  }
  return baselineTargetPath(probe);
}

/** Build the baseline URL for a learner from the resolved target path. */
export function baselineTargetUrl(target: string, learnerId: string, name: string): string {
  return `${target}?learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(name)}`;
}

// ---------------------------------------------------------------------------
// Start-error mapping (board 1e) — 409 gate → NEUTRAL learner waiting screen
// ---------------------------------------------------------------------------

export type BaselineStartFailure =
  /** ADR 0014 readiness gate: a grown-up still owes required input — show the
   * child-safe waiting screen (no blame, no admin vocabulary, no adult names). */
  | "waiting_for_grown_ups"
  /** assessment-svc unconfigured/unreachable — candidate for the legacy hand-off. */
  | "service_unavailable"
  /** 503 access_context_unavailable — required access supports could not be
   * read and no unexpired snapshot exists; show a recoverable retryable state
   * and never proceed without supports or display an incorrect answer. */
  | "access_context_unavailable"
  /** The bank cannot measure this learner's grade band (503 bank_insufficient,
   * AIVO-P0-06 adequacy gate) or no qualified adult instrument exists (409
   * adult_baseline_unsupported). NON-RETRYABLE content-capability refusal:
   * it clears only when an adequate bank version is imported and approved,
   * so the runner owes it an honest "not available for this grade yet" card
   * — never the retry card ("try again in a moment" can never come true) and
   * never the legacy quiz (which cannot measure ability at all). */
  | "grade_unsupported"
  /** 409 COPPA_CONSENT_REQUIRED with `action: "record_consent"` — open the
   * consent step for this learner, never a "try again" (retrying the same
   * request without consent can never succeed). */
  | "consent_required"
  /** anything else — the honest retry card. */
  | "error";

const SERVICE_CODES = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "ADAPTIVE_BASELINE_UNAVAILABLE"]);

/**
 * Classify a failed baseline start. The 409 prerequisite gate is surfaced by
 * the client as a FIRST-CLASS code (see startAdaptiveBaseline in
 * lib/api/baseline-new.ts) — it must map to the waiting screen, never to the
 * generic error card and never to the legacy quiz (which would bypass the
 * server-enforced readiness gate).
 */
export function classifyBaselineStartError(code: string | undefined): BaselineStartFailure {
  if (code === BASELINE_PREREQUISITES_INCOMPLETE) return "waiting_for_grown_ups";
  if (code === "COPPA_CONSENT_REQUIRED") return "consent_required";
  if (code === BASELINE_ACCESS_CONTEXT_UNAVAILABLE) return "access_context_unavailable";
  if (code === BASELINE_BANK_INSUFFICIENT || code === BASELINE_BANK_UNAVAILABLE || code === ADULT_BASELINE_UNSUPPORTED) {
    return "grade_unsupported";
  }
  if (code && SERVICE_CODES.has(code)) return "service_unavailable";
  return "error";
}
