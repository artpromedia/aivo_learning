/**
 * Parent-onboarding submit gate (W-01) — the PURE decision seam.
 *
 * The onboarding assessment submit used to be fire-and-forget: a failed or
 * incomplete submission still advanced the parent into the baseline chain,
 * with the draft silently left un-submitted. This module inspects the actual
 * Result envelope of POST /api/assessments/:learnerId/submit and decides —
 * deterministically, unit-testably — what the flow may do next:
 *
 *   - success + syncStatus synced/submitted   → advance (confirmed)
 *   - success + syncStatus sync_pending       → advance, but labeled honestly
 *     ("Submitted — syncing"): the durable server-side outbox keeps retrying,
 *     so the parent may proceed past the assessment step.
 *   - success + syncStatus sync_failed        → BLOCKED with retry (the outbox
 *     parked; advancing would silently strand the canonical sync).
 *   - 422 INCOMPLETE (error.missing[])        → route back into the runner at
 *     the first section with a missing answer.
 *   - any other error                         → honest error state with retry.
 */
import type { Result } from "@/lib/contracts/types";
import { learnerNameParam } from "@/lib/onboarding/learner-name";

/**
 * Where a confirmed parent-assessment submit goes next.
 *
 * A caller that passed a same-origin `returnTo` (the first-run checklist, the
 * learner brain watch) gets it back: their baseline is already settled and
 * the onboarding chain would mint a duplicate session. Every other submit
 * opens the contributor step ("Who should contribute?"), so a family is
 * always offered a second parent, teacher, therapist or caregiver. The step
 * keeps skip and continue enabled and requires nobody, so "just you is
 * enough" still holds; it then hands on to the official-record station and
 * the baseline. Sending the parent straight to the setup home skipped this
 * step for every family.
 */
export function afterSubmitHref(returnTo: string, learnerId: string, learnerName: string): string {
  if (returnTo) return returnTo;
  return `/onboarding/contributors?learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(learnerName)}`;
}

export type SubmitGateDecision =
  | {
      kind: "advance";
      /** Normalized visible status the UI must label honestly. */
      syncStatus: "synced" | "submitted" | "sync_pending";
      /** True when the canonical sync has NOT been confirmed yet. */
      syncing: boolean;
    }
  | { kind: "blocked_sync_failed" }
  | { kind: "incomplete"; missing: string[]; step: number }
  | { kind: "error"; code: string };

/**
 * 1-based runner step of the first section containing a missing answer.
 * `missing` entries are namespaced `${sectionKey}.${questionId}`; an unknown
 * section falls back to step 1 (never strands the parent on a dead screen).
 */
export function stepForMissing(missing: string[], sectionKeys: readonly string[]): number {
  for (const key of missing) {
    const section = key.split(".")[0];
    const idx = sectionKeys.indexOf(section);
    if (idx >= 0) return idx + 1;
  }
  return 1;
}

export function decideAfterSubmit(
  res: Result<{ syncStatus?: string }>,
  sectionKeys: readonly string[],
): SubmitGateDecision {
  if (res.status === "success") {
    const raw = res.data?.syncStatus ?? "submitted";
    if (raw === "sync_failed") return { kind: "blocked_sync_failed" };
    const syncStatus = raw === "synced" ? "synced" : raw === "sync_pending" ? "sync_pending" : "submitted";
    return { kind: "advance", syncStatus, syncing: syncStatus !== "synced" };
  }
  const missing = (res as { error?: { missing?: unknown } }).error?.missing;
  if (Array.isArray(missing) && missing.length > 0) {
    const keys = missing.filter((m): m is string => typeof m === "string");
    return { kind: "incomplete", missing: keys, step: stepForMissing(keys, sectionKeys) };
  }
  return { kind: "error", code: res.error?.code ?? "UNKNOWN" };
}

/**
 * Whether a saved draft is a LEGACY-instrument draft (plain string/array
 * answers, no {v,k,…} construct cells). Instrument-version pinning: an
 * in-flight legacy draft keeps the legacy AssessmentRunner so no progress is
 * lost; empty or construct-cell drafts run the role instrument
 * (review → attest → gated submit).
 */
export function isLegacyDraft(answers: Record<string, unknown> | null | undefined): boolean {
  if (!answers) return false;
  const values = Object.values(answers);
  if (values.length === 0) return false;
  const isCell = (v: unknown) =>
    !!v && typeof v === "object" && !Array.isArray(v) && ("v" in (v as object) || "k" in (v as object));
  return !values.some(isCell);
}
