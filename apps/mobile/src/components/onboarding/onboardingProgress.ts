/**
 * Durable first-run onboarding progress (web-sequence parity).
 *
 * The server holds NO onboarding cursor — but it does serve ONE canonical
 * stage projection (assessment-svc `adaptive-onboarding-1.0`, wire twin in
 * apps/web/src/lib/api/onboarding-projection.ts). Resume is device-durable: a
 * small JSON record in expo-secure-store keyed by BOTH the signed-in guardian
 * and the learner being onboarded — `aivo.onboarding.${userId}.${learnerId}`
 * — plus a per-user pointer key so a cold start can find the learner whose
 * flow was in flight.
 *
 * The stored cursor is a HINT (an offline hint), never truth: on mount the
 * flow revalidates it against the canonical projection when the injected
 * `getAdaptiveOnboardingProjection` read is present and answers, and falls
 * back to the original sequential server reads (getLearner, getLearnerPlan,
 * getOrCreateParentAssessment, getBrainCloneReadiness, getBrainCloneState)
 * whenever the projection is unavailable — so resume never breaks. Either
 * way the flow re-opens at the FIRST station whose server truth is missing.
 * Free plan is special-cased per product rule: billing reports
 * `planId:"free"` both before and after an explicit Free activation, so Free
 * only counts as a completed plan choice when the stored record says the
 * parent explicitly chose it (written only after a server-confirmed
 * activateFreePlan) — the projection carries no plan state, so the plan
 * station keeps this client-known check on both paths.
 *
 * PURE + alias-free at runtime (store and reads are injected) so the whole
 * module runs under `node --experimental-strip-types --test`.
 */

/**
 * CTX non-duplication: the school station left the sequence — the Parent
 * Assessment's education-context step owns the initial capture (one surface
 * asks the schooling mode), and the Curriculum tab's editor handles later
 * changes. Pre-CTX stored cursors at "school" migrate to "plan" in
 * `parseStoredProgress`.
 */
export const ONBOARDING_STEPS = [
  "addLearner",
  "plan",
  "assessment",
  "contributors",
  "officialRecord",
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
   * "invite": the guardian arrived from an accepted invite, so the plan
   * station belongs to the inviting parent's flow and is not re-gated.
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
    // Pre-CTX cursors stored at the retired school station resume at plan
    // (the station that followed it) instead of restarting the whole flow.
    const step = rec.step === "school" ? "plan" : rec.step;
    if (!(ONBOARDING_STEPS as readonly string[]).includes(step)) return null;
    return {
      step: step as OnboardingStep,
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

/**
 * The add-learner save whose outcome is unknown: one record per signed-in
 * guardian, beside the progress records above.
 *
 * The station creates the learner with an operation key identity-svc dedupes
 * on. When the answer is lost the key and the exact body must outlive the
 * app being closed, or the next save carries a new key and creates the same
 * child twice. No learner id exists yet, so the record is keyed by the
 * guardian alone. The value is opaque here (the shared module
 * apps/web/src/lib/api/pending-learner-create.ts writes and reads it, and
 * decides whether a restored record may be reused); this module only stores
 * it, so it stays free of imports.
 */
export function pendingLearnerCreateKeyFor(userId: string): string {
  return `aivo.onboarding.${safeId(userId)}.pending-learner-create`;
}

/** Best-effort read of the stored record. Failures → null (a new key is minted, as before). */
export async function loadPendingLearnerCreate(store: ProgressStore, userId: string): Promise<string | null> {
  if (!userId) return null;
  try {
    return await store.getItem(pendingLearnerCreateKeyFor(userId));
  } catch {
    return null;
  }
}

/** Keep the serialized pending save, or remove it when `raw` is null. Never blocks the flow. */
export async function savePendingLearnerCreate(store: ProgressStore, userId: string, raw: string | null): Promise<void> {
  if (!userId) return;
  try {
    if (raw) await store.setItem(pendingLearnerCreateKeyFor(userId), raw);
    else await store.removeItem(pendingLearnerCreateKeyFor(userId));
  } catch {
    /* device persistence is an optimization — never fail the flow over it */
  }
}

/** Remove the record: the save was confirmed or refused, or the draft was abandoned. */
export async function clearPendingLearnerCreate(store: ProgressStore, userId: string): Promise<void> {
  await savePendingLearnerCreate(store, userId, null);
}

/**
 * Minimal structural view of the canonical onboarding projection
 * (assessment-svc `adaptive-onboarding-1.0`). Declared locally so this module
 * stays alias-free at runtime; the full wire twin lives in
 * apps/web/src/lib/api/onboarding-projection.ts.
 */
export interface OnboardingProjectionLike {
  stages?: Array<{ id?: string; status?: string } | null> | null;
}

/** The server reads the revalidation walks (structurally satisfied by `api`
 *  plus the injected projection read — see screens/Onboarding.tsx). */
export interface ProgressReads {
  getLearner(id: string): Promise<{ status: string; data?: { id: string } | null }>;
  getLearnerPlan(id: string): Promise<{ status: string; data?: { planId: string } | null }>;
  getOrCreateParentAssessment(id: string): Promise<{ status: string; data?: { submitted?: boolean } | null }>;
  getBrainCloneReadiness(
    id: string,
  ): Promise<{ status: string; data?: { sources?: Array<{ type: string; status: string }> } | null }>;
  getBrainCloneState(id: string): Promise<{ status: string; data?: { inReview?: boolean } | null }>;
  /**
   * Optional: the ONE canonical stage projection. When present and answering,
   * it replaces the sequential reads above (the plan station keeps its
   * client-known check — the projection carries no plan state).
   */
  getAdaptiveOnboardingProjection?(
    id: string,
  ): Promise<{ status: string; data?: OnboardingProjectionLike | null }>;
}

/**
 * Stored step id → canonical projection stage id, for the stations the
 * projection owns. plan/pin have no projection stage: pin is device-local,
 * and plan keeps its client-known check.
 * officialRecord is projection-owned: the server marks the stage `optional`
 * when no required document entry exists, which counts as satisfied — the
 * station never gates a resume unless a policy REQUIRES the document.
 */
const PROJECTION_STAGE_FOR_STEP: Partial<Record<OnboardingStep, string>> = {
  addLearner: "add_learner",
  assessment: "parent_assessment",
  contributors: "contributors",
  officialRecord: "official_record",
  baseline: "baseline",
  review: "brain_approval",
};

/**
 * Station-dot state for the on-screen progress bar.
 *
 * The journey design system forbids a client claiming COMPLETION (handoff
 * 04-ACCEPTANCE "Station 1": the stepper and the bar read one server
 * checklist). The old bar painted every dot before the current index as done,
 * which is index arithmetic, not truth — a family who skipped forward after a
 * resume saw ✓ on stations the server had never seen.
 *
 * So:
 *   • `complete` is claimed ONLY when the canonical projection says that
 *     station's stage is complete;
 *   • `visited` is the honest device fact for a station this device has moved
 *     past but the server has not confirmed (and for the two stations the
 *     projection does not model at all — plan and pin);
 *   • `current` is where the family is now;
 *   • `todo` is everything else.
 *
 * `stages === null` (projection unavailable) therefore degrades to
 * current/visited/todo and never to a ✓.
 */
export type StationDotState = "complete" | "current" | "visited" | "todo";

export function stationDotStates(
  phase: OnboardingStep,
  stages: NonNullable<OnboardingProjectionLike["stages"]> | null,
): Record<OnboardingStep, StationDotState> {
  const current = stepIndex(phase);
  const out = {} as Record<OnboardingStep, StationDotState>;
  for (const station of ONBOARDING_STEPS) {
    const index = stepIndex(station);
    if (index === current) {
      out[station] = "current";
      continue;
    }
    const stageId = PROJECTION_STAGE_FOR_STEP[station];
    const stage = stageId && stages ? stages.find((s) => s?.id === stageId) : undefined;
    if (stage?.status === "complete") {
      out[station] = "complete";
      continue;
    }
    out[station] = index < current ? "visited" : "todo";
  }
  return out;
}

/**
 * Revalidate a stored cursor against server truth and return the step the
 * flow should actually re-open at: the stored step when every gated station
 * before it is confirmed server-side, otherwise the FIRST station whose truth
 * is missing (an unreachable/erroring read counts as missing — fail closed to
 * the earlier station, never fake completion).
 *
 * Prefers the ONE canonical onboarding projection when the injected read is
 * present and answers with stages; any projection failure (unavailable,
 * denied, learner gone) falls back to the original sequential reads below so
 * resume never breaks.
 */
export async function revalidateStoredStep(
  learnerId: string,
  stored: OnboardingProgressState,
  reads: ProgressReads,
): Promise<OnboardingStep> {
  const target = stored.step;

  if (!learnerId) return "addLearner";
  if (stepIndex(target) <= stepIndex("addLearner")) return target;

  if (reads.getAdaptiveOnboardingProjection) {
    try {
      const res = await reads.getAdaptiveOnboardingProjection(learnerId);
      const stages = res.status === "success" ? (res.data?.stages ?? null) : null;
      if (Array.isArray(stages) && stages.length > 0) {
        return revalidateWithProjection(learnerId, stored, reads, stages);
      }
    } catch {
      /* fall through to the sequential-read path */
    }
  }
  return revalidateViaSequentialReads(learnerId, stored, reads);
}

/**
 * Projection path: one canonical read answers every projection-owned station.
 * A stage is confirmed when the server marks it complete — or optional (a
 * skippable station whose absence is legitimate). The learner row itself is
 * confirmed by construction: the projection endpoint 404s for a gone learner
 * and that failure lands on the fallback path.
 */
async function revalidateWithProjection(
  learnerId: string,
  stored: OnboardingProgressState,
  reads: ProgressReads,
  stages: NonNullable<OnboardingProjectionLike["stages"]>,
): Promise<OnboardingStep> {
  const target = stored.step;
  const past = (station: OnboardingStep) => stepIndex(target) > stepIndex(station);
  const satisfied = (stageId: string): boolean => {
    const stage = stages.find((s) => s?.id === stageId);
    return stage?.status === "complete" || stage?.status === "optional";
  };

  for (const station of ONBOARDING_STEPS) {
    if (!past(station)) break;
    if (station === "plan") {
      // Client-known plan gate, unchanged from the sequential path: the
      // projection carries no plan state and Free needs the explicit choice.
      if (stored.entry === "invite") continue;
      const plan = await reads.getLearnerPlan(learnerId);
      const planKnown = plan.status === "success" && !!plan.data;
      const planComplete =
        planKnown && (plan.data!.planId !== "free" ? true : stored.freeChosen === true);
      if (!planComplete) return "plan";
      continue;
    }
    const stageId = PROJECTION_STAGE_FOR_STEP[station];
    if (stageId && !satisfied(stageId)) return station;
    // pin: device-local — no server gate (unchanged).
  }
  return target;
}

/**
 * Sequential-read fallback (the original revalidation path, kept verbatim so
 * mobile resume works even when the projection endpoint is unreachable).
 *
 * Gate map (skippable stations gate nothing — their absence is legitimate):
 *   addLearner     → api.getLearner returns the learner
 *   plan           → api.getLearnerPlan shows a non-free plan, OR the stored
 *                    record says Free was explicitly chosen (freeChosen)
 *   assessment     → api.getOrCreateParentAssessment reports submitted
 *   contributors   → skippable (system minimum); no server gate
 *   officialRecord → skippable (optional document); the sequential reads
 *                    carry no document truth, so only the projection path can
 *                    gate it (when a policy REQUIRES the document)
 *   baseline       → getBrainCloneReadiness shows learner_baseline complete,
 *                    or the clone is already parent-approved (subsumes it)
 *   review         → getBrainCloneState exists and is out of review (approved)
 */
async function revalidateViaSequentialReads(
  learnerId: string,
  stored: OnboardingProgressState,
  reads: ProgressReads,
): Promise<OnboardingStep> {
  const target = stored.step;
  const past = (station: OnboardingStep) => stepIndex(target) > stepIndex(station);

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
