/**
 * Durable first-run onboarding progress (web-sequence parity).
 *
 * There is NO server-held onboarding cursor endpoint (the only server hint is
 * the invite-accept `next: "parent_assessment"` in identity-svc), so resume is
 * device-durable: a small JSON record in expo-secure-store keyed by BOTH the
 * signed-in guardian and the learner being onboarded —
 * `aivo.onboarding.${userId}.${learnerId}` — plus a per-user pointer key so a
 * cold start can find the learner whose flow was in flight.
 *
 * The stored cursor is a HINT, never truth: on mount the flow revalidates each
 * completed station against real server reads (getLearner, getLearnerPlan,
 * getOrCreateParentAssessment, getBrainCloneReadiness, getBrainCloneState) and
 * re-opens at the FIRST station whose server truth is missing. Free plan is
 * special-cased per product rule: billing reports `planId:"free"` both before
 * and after an explicit Free activation, so Free only counts as a completed
 * plan choice when the stored record says the parent explicitly chose it
 * (written only after a server-confirmed activateFreePlan).
 *
 * PURE + alias-free at runtime (store and reads are injected) so the whole
 * module runs under `node --experimental-strip-types --test`.
 */

export const ONBOARDING_STEPS = [
  "addLearner",
  "school",
  "plan",
  "assessment",
  "contributors",
  "baseline",
  "review",
  "pin",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function stepIndex(step: OnboardingStep): number {
  return ONBOARDING_STEPS.indexOf(step);
}

export interface OnboardingProgressState {
  step: OnboardingStep;
  /**
   * True ONLY after a server-confirmed api.activateFreePlan — the explicit
   * "Continue with Free" choice. Never inferred from a free plan read.
   */
  freeChosen?: boolean;
  /**
   * "invite": the guardian arrived from an accepted invite, so the school and
   * plan stations belong to the inviting parent's flow and are not re-gated.
   */
  entry?: "full" | "invite";
  updatedAt: string;
}

/** Minimal async key-value contract (satisfied by the SecureStore adapter). */
export interface ProgressStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** SecureStore keys allow only [A-Za-z0-9._-]; ids are sanitized, not trusted. */
function safeId(id: string): string {
  return String(id).replace(/[^A-Za-z0-9._-]/g, "_");
}

/** Per-user+learner progress record key. */
export function progressKeyFor(userId: string, learnerId: string): string {
  return `aivo.onboarding.${safeId(userId)}.${safeId(learnerId)}`;
}

/** Per-user pointer to the learner whose onboarding was last in flight. */
export function progressPointerKeyFor(userId: string): string {
  return `aivo.onboarding.${safeId(userId)}.last-learner`;
}

/**
 * Parse a stored record. Anything malformed — bad JSON, unknown step, missing
 * fields — returns null so the flow starts safely from the beginning instead
 * of honoring a corrupted cursor.
 */
export function parseStoredProgress(raw: string | null | undefined): OnboardingProgressState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.step !== "string") return null;
    if (!(ONBOARDING_STEPS as readonly string[]).includes(rec.step)) return null;
    return {
      step: rec.step as OnboardingStep,
      freeChosen: rec.freeChosen === true,
      entry: rec.entry === "invite" ? "invite" : "full",
      updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : "",
    };
  } catch {
    return null;
  }
}

/** Best-effort read of the record for a KNOWN learner. Failures → null. */
export async function loadStoredProgress(
  store: ProgressStore,
  userId: string,
  learnerId: string,
): Promise<OnboardingProgressState | null> {
  if (!userId || !learnerId) return null;
  try {
    return parseStoredProgress(await store.getItem(progressKeyFor(userId, learnerId)));
  } catch {
    return null;
  }
}

/** Cold-start resume: follow the per-user pointer to the in-flight learner. */
export async function loadResumableProgress(
  store: ProgressStore,
  userId: string,
): Promise<{ learnerId: string; state: OnboardingProgressState } | null> {
  if (!userId) return null;
  try {
    const learnerId = await store.getItem(progressPointerKeyFor(userId));
    if (!learnerId) return null;
    const state = await loadStoredProgress(store, userId, learnerId);
    return state ? { learnerId, state } : null;
  } catch {
    return null;
  }
}

/** Best-effort durable write (record + pointer). Persistence never blocks the flow. */
export async function saveStoredProgress(
  store: ProgressStore,
  userId: string,
  learnerId: string,
  state: Omit<OnboardingProgressState, "updatedAt">,
): Promise<void> {
  if (!userId || !learnerId) return;
  try {
    const record: OnboardingProgressState = { ...state, updatedAt: new Date().toISOString() };
    await store.setItem(progressKeyFor(userId, learnerId), JSON.stringify(record));
    await store.setItem(progressPointerKeyFor(userId), learnerId);
  } catch {
    /* device persistence is an optimization — never fail the flow over it */
  }
}

/** Clear the record + pointer once onboarding completes (or is invalidated). */
export async function clearStoredProgress(store: ProgressStore, userId: string, learnerId: string): Promise<void> {
  if (!userId) return;
  try {
    if (learnerId) await store.removeItem(progressKeyFor(userId, learnerId));
    const pointer = await store.getItem(progressPointerKeyFor(userId));
    if (pointer === learnerId) await store.removeItem(progressPointerKeyFor(userId));
  } catch {
    /* best-effort */
  }
}

/** The server reads the revalidation walks (structurally satisfied by `api`). */
export interface ProgressReads {
  getLearner(id: string): Promise<{ status: string; data?: { id: string } | null }>;
  getLearnerPlan(id: string): Promise<{ status: string; data?: { planId: string } | null }>;
  getOrCreateParentAssessment(id: string): Promise<{ status: string; data?: { submitted?: boolean } | null }>;
  getBrainCloneReadiness(
    id: string,
  ): Promise<{ status: string; data?: { sources?: Array<{ type: string; status: string }> } | null }>;
  getBrainCloneState(id: string): Promise<{ status: string; data?: { inReview?: boolean } | null }>;
}

/**
 * Revalidate a stored cursor against server truth and return the step the
 * flow should actually re-open at: the stored step when every gated station
 * before it is confirmed server-side, otherwise the FIRST station whose truth
 * is missing (an unreachable/erroring read counts as missing — fail closed to
 * the earlier station, never fake completion).
 *
 * Gate map (skippable stations gate nothing — their absence is legitimate):
 *   addLearner   → api.getLearner returns the learner
 *   school       → skippable (skip = standards fallback); no server gate
 *   plan         → api.getLearnerPlan shows a non-free plan, OR the stored
 *                  record says Free was explicitly chosen (freeChosen)
 *   assessment   → api.getOrCreateParentAssessment reports submitted
 *   contributors → skippable (system minimum); no server gate
 *   baseline     → getBrainCloneReadiness shows learner_baseline complete, or
 *                  the clone is already parent-approved (approval subsumes it)
 *   review       → getBrainCloneState exists and is out of review (approved)
 */
export async function revalidateStoredStep(
  learnerId: string,
  stored: OnboardingProgressState,
  reads: ProgressReads,
): Promise<OnboardingStep> {
  const target = stored.step;
  const past = (station: OnboardingStep) => stepIndex(target) > stepIndex(station);

  if (!learnerId) return "addLearner";
  if (!past("addLearner")) return target;

  const learner = await reads.getLearner(learnerId);
  if (learner.status !== "success" || !learner.data?.id) return "addLearner";

  if (past("plan") && stored.entry !== "invite") {
    const plan = await reads.getLearnerPlan(learnerId);
    const planKnown = plan.status === "success" && !!plan.data;
    const planComplete =
      planKnown && (plan.data!.planId !== "free" ? true : stored.freeChosen === true);
    if (!planComplete) return "plan";
  }

  if (past("assessment")) {
    const assessment = await reads.getOrCreateParentAssessment(learnerId);
    if (assessment.status !== "success" || assessment.data?.submitted !== true) return "assessment";
  }

  if (past("baseline")) {
    const [readiness, clone] = await Promise.all([
      reads.getBrainCloneReadiness(learnerId),
      reads.getBrainCloneState(learnerId),
    ]);
    const cloneApproved = clone.status === "success" && !!clone.data && clone.data.inReview === false;
    const baselineComplete =
      (readiness.status === "success" &&
        (readiness.data?.sources ?? []).some((s) => s.type === "learner_baseline" && s.status === "complete")) ||
      cloneApproved;
    if (!baselineComplete) return "baseline";
    if (past("review") && !cloneApproved) return "review";
  }

  return target;
}
