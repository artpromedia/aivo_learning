/**
 * O3 (owner accepted the recommended default on 2026-11-15): kindergarten
 * lessons inherit the lesson shell's gates.
 *
 * The K stage replaces learning-svc's lesson-shell prepare for a K learner,
 * so the gates that prepare runs must also hold on the K path. The K open
 * and the K eligibility read them from the lesson shell's OWN readiness
 * check: learning-svc's per-learner readiness projection
 * (GET /api/learning/lesson-shell/tutors?learnerId=), which runs the same
 * decision prepare serves by (decideLessonReadiness and decideBaselineGate:
 * "the hub and the serve can no longer disagree"). Nothing here re-derives
 * a lesson-shell rule.
 *
 * Covered here: `baseline_required`. A learner without a completed
 * Discovery baseline is refused a K lesson unless the lesson shell itself
 * would serve (placement deferred because the bank cannot measure the
 * grade). A completed baseline (learner_profiles.baseline_completed_at, the
 * row prepare reads) clears the gate without asking learning-svc.
 *
 * Fail closed: when the readiness check cannot be read (learning-svc
 * unconfigured, unreachable, refusing, or an answer without this tutor) the
 * verdict is `unavailable`. The eligibility then offers no K stage (the
 * stage keeps the lesson shell, which runs every gate itself) and the open
 * refuses with a retryable 503.
 *
 * Not covered here (the lesson shell's readiness check does not report
 * them): the whole-learner serve policy and the tutor-unavailable state.
 * See the O3 report for what learning-svc must expose.
 */
import { eq } from "drizzle-orm";
import { learnerProfiles } from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { learningSvcBaseUrl } from "./outbox-drain.js";

export const LESSON_SHELL_READINESS_PATH = "/api/learning/lesson-shell/tutors";
export const LESSON_SHELL_READINESS_TIMEOUT_MS = 2_500;

export type KLessonShellGate =
  | { kind: "clear"; source: "baseline_completed" | "lesson_shell_readiness" }
  | { kind: "baseline_required" }
  | { kind: "unavailable"; reason: string };

/** The lesson-shell readiness answer (the parts this module reads). */
export interface LessonShellReadinessAnswer {
  readiness?: Record<string, { readinessV2?: { reasons?: unknown } } | undefined>;
}

/**
 * Readiness reasons that the projection reports INSTEAD of judging the
 * baseline: decideLessonReadiness checks entitlement and consent before the
 * baseline (else-if), and reports `placement_deferred` only when the state
 * is not locked. With one of these the answer says nothing about the
 * baseline, while lesson-shell prepare checks the baseline before
 * entitlement and refuses either way.
 */
const BASELINE_UNJUDGED_REASONS: ReadonlySet<string> = new Set(["not_entitled", "consent_required"]);

/**
 * Pure: the K verdict from what the lesson shell's readiness check said for
 * this tutor. Precondition: the caller has already found no completed
 * baseline (readKLessonShellGate asks only then).
 *
 * `baseline_required` among its reasons refuses. `placement_deferred`
 * clears (the lesson shell itself would serve). A locked answer that did
 * not judge the baseline (not_entitled, consent_required) is NOT a clear
 * gate: the baseline is known to be missing and nothing says placement is
 * deferred, so it refuses as baseline_required, as prepare would. Any other
 * answer clears the baseline gate (inventory verdicts are the K planner's to
 * judge: the K stage serves K packs, not lesson-shell templates).
 */
export function kGateFromReadiness(answer: unknown, tutorKey: string): KLessonShellGate {
  if (!answer || typeof answer !== "object") return { kind: "unavailable", reason: "readiness_unreadable" };
  const readiness = (answer as LessonShellReadinessAnswer).readiness;
  const row = readiness && typeof readiness === "object" ? readiness[tutorKey] : undefined;
  const reasons = row?.readinessV2?.reasons;
  if (!Array.isArray(reasons)) return { kind: "unavailable", reason: "readiness_missing_tutor" };
  if (reasons.includes("baseline_required")) return { kind: "baseline_required" };
  if (reasons.includes("placement_deferred")) return { kind: "clear", source: "lesson_shell_readiness" };
  if (reasons.some((reason) => typeof reason === "string" && BASELINE_UNJUDGED_REASONS.has(reason))) {
    return { kind: "baseline_required" };
  }
  return { kind: "clear", source: "lesson_shell_readiness" };
}

export interface KLessonShellGateDeps {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

/** Whether learner_profiles records a completed baseline (the row prepare reads). */
async function baselineCompleted(db: any, learnerId: string): Promise<boolean> {
  const [row] = await db
    .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, learnerId))
    .limit(1);
  return Boolean(row?.baselineCompletedAt);
}

/** The lesson-shell gates for a K lesson of `tutorKey`. Never throws. */
export async function readKLessonShellGate(
  db: any,
  input: { tenantId: string; learnerId: string; tutorKey: string },
  deps: KLessonShellGateDeps = {},
): Promise<KLessonShellGate> {
  try {
    if (await baselineCompleted(db, input.learnerId)) return { kind: "clear", source: "baseline_completed" };
  } catch {
    return { kind: "unavailable", reason: "baseline_unreadable" };
  }
  const base = learningSvcBaseUrl(deps.env ?? process.env);
  if (!base) return { kind: "unavailable", reason: "learning_svc_unconfigured" };
  const result = await callInternalService<unknown>({
    serviceName: "tutor-svc",
    audience: "learning-svc",
    method: "GET",
    url: `${base}${LESSON_SHELL_READINESS_PATH}?learnerId=${encodeURIComponent(input.learnerId)}`,
    tenantId: input.tenantId,
    timeoutMs: LESSON_SHELL_READINESS_TIMEOUT_MS,
    retries: 0,
    fetchImpl: deps.fetchImpl,
  });
  if (!result.ok) return { kind: "unavailable", reason: result.error };
  return kGateFromReadiness(result.data, input.tutorKey);
}
