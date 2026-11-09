/**
 * Assessment submission flow — the pure decision layer behind the mobile
 * AssessmentForm's explicit submit tail (review → attest → SUBMIT).
 *
 * No React, no native imports, no path aliases: every input is a plain value,
 * so the whole classification is unit-tested under plain `node --test`
 * (src/__tests__/assessment-submit-gate.test.ts) exactly like the lesson-lock
 * controller.
 *
 * Truthfulness invariants encoded here:
 *  - "completed" (the green thank-you) requires the server-visible
 *    syncStatus === "synced". A submission that was durably accepted but is
 *    still syncing to the canonical store ("submitted"/"sync_pending"/
 *    "sync_failed") displays as PENDING — it does not count toward the
 *    learner's baseline readiness until the canonical write is confirmed.
 *  - A 422 INCOMPLETE response carries the server's `missing[]` keys
 *    (namespaced `${section}.${question}`); the UI jumps to the first
 *    incomplete section rather than showing a dead-end error.
 *  - A NETWORK failure of the submit fetch itself is an OFFLINE outcome — the
 *    caller queues a durable retry; it must never be rendered as success.
 */

/** The `error` member of the shared Result envelope (lib/contracts/types),
 *  plus the `missing[]` list the assessment submit route attaches on 422. */
export interface ApiErrorShape {
  code: string;
  message: string;
  ref?: string;
  missing?: string[];
  details?: Record<string, unknown>;
}

/** Structural mirror of the shared Result<T> envelope. */
export interface ResultShape<T> {
  status: "loading" | "error" | "success";
  data?: T;
  error?: ApiErrorShape;
}

/** What the submit endpoint answers with on success (subset we consume). */
export interface SubmitResponseShape {
  submitted?: boolean;
  syncStatus?: string;
}

export type SubmitOutcome =
  /** Durably accepted server-side. `syncStatus` is the server-visible status. */
  | { kind: "submitted"; syncStatus: string }
  /** 422 INCOMPLETE — jump to the first section with a missing answer. */
  | { kind: "incomplete"; missing: string[]; firstMissingStep: number }
  /** The submit fetch never reached the server — queue a durable retry. */
  | { kind: "offline" }
  /** Any other failure — honest error + retry (same submission; the server is
   *  idempotent, so retrying is just calling submit again). */
  | { kind: "failed" };

/** The server's completeness-gate error code (422). */
export const INCOMPLETE_CODE = "INCOMPLETE";
/** lib/api `call()` maps a thrown fetch (offline / DNS / abort) to this code. */
export const NETWORK_CODE = "NETWORK";

function missingOf(error: ApiErrorShape | undefined): string[] {
  if (!error) return [];
  if (Array.isArray(error.missing)) return error.missing.filter((m) => typeof m === "string");
  const detailMissing = error.details?.missing;
  if (Array.isArray(detailMissing)) return detailMissing.filter((m): m is string => typeof m === "string");
  return [];
}

/** Index (0-based step) of the first section named by a missing `${section}.${q}` key. */
export function firstMissingStep(missing: string[], sectionKeys: string[]): number {
  for (const key of missing) {
    const sectionKey = key.split(".")[0];
    const idx = sectionKeys.indexOf(sectionKey);
    if (idx >= 0) return idx;
  }
  return -1;
}

/** Bare question ids from `missing[]` that belong to `sectionKey` (for field errors). */
export function missingIdsForSection(missing: string[], sectionKey: string): string[] {
  return missing
    .filter((k) => k.startsWith(`${sectionKey}.`))
    .map((k) => k.slice(sectionKey.length + 1))
    .filter((id) => id.length > 0);
}

/**
 * Classify the Result of api.submitAssessment into the one outcome the form
 * acts on. Success REQUIRES the success envelope — anything else is an error
 * path; there is no fake-success fallback.
 */
export function classifySubmitResult(
  res: ResultShape<SubmitResponseShape>,
  sectionKeys: string[],
): SubmitOutcome {
  if (res.status === "success" && res.data) {
    return { kind: "submitted", syncStatus: res.data.syncStatus ?? "submitted" };
  }
  const error = res.status === "error" ? res.error : undefined;
  const missing = missingOf(error);
  if (error?.code === INCOMPLETE_CODE || missing.length > 0) {
    return { kind: "incomplete", missing, firstMissingStep: firstMissingStep(missing, sectionKeys) };
  }
  if (error?.code === NETWORK_CODE) return { kind: "offline" };
  return { kind: "failed" };
}

/**
 * How an ACCEPTED submission displays. Only the confirmed canonical write
 * ("synced") earns the success panel; every other visible status
 * ("submitted", "sync_pending", "sync_failed") is the honest amber
 * "Submitted — syncing" pending state.
 */
export function submittedDisplay(syncStatus: string): "completed" | "sync_pending" {
  return syncStatus === "synced" ? "completed" : "sync_pending";
}

/** The baseline start/finalize prerequisite-gate code (ADR 0014). */
export const BASELINE_PREREQ_CODE = "baseline_prerequisites_incomplete";

/**
 * Detect the baseline prerequisite 409 from the Result error envelope.
 *
 * assessment-svc answers `{ error: "baseline_prerequisites_incomplete",
 * code: "baseline_prerequisites_incomplete", readiness: {...} }` with HTTP 409.
 * The shared transport (lib/api/wire/transport.ts viaServiceWrite) surfaces a
 * non-ok body as `error.code = "SVC_409"`, `error.message = body.error`
 * (a string here), and `error.details = <the whole body>` — so the reliable
 * markers are details.code / details.error, with message and code checked as
 * fallbacks in case the envelope is ever passed through verbatim.
 */
export function isBaselinePrereqIncomplete(error: ApiErrorShape | undefined | null): boolean {
  if (!error) return false;
  if (error.code === BASELINE_PREREQ_CODE || error.message === BASELINE_PREREQ_CODE) return true;
  const d = error.details;
  return !!d && (d.code === BASELINE_PREREQ_CODE || d.error === BASELINE_PREREQ_CODE);
}
