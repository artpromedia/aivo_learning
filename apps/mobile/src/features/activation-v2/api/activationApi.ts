/**
 * Activation v2 API surface — thin, typed wrappers over EXISTING backend
 * contracts only. The handoff shipped this as an idealized interface; this
 * port trims it to exactly what the repo's contracts can honestly serve, and
 * `bindRealApi.ts` is the one place the binding happens. No fake success:
 * callers receive the server result or the thrown error, never a synthesized
 * ok. Pure + alias-free so it runs under `node --experimental-strip-types
 * --test`.
 *
 * ADAPTATIONS FROM THE HANDOFF (README: "a first commit to review and adapt"):
 *
 * 1. CONSENT ORDER. The handoff assumed a server-side PRE-learner consent
 *    grant (`grantConsent` before `createLearner`, receipt id threaded into
 *    creation). This platform's consent contract is learner-keyed everywhere:
 *    `consents.learner_id` is NOT NULL, `hasActiveConsent(learnerId)` is the
 *    gate the tutor orchestrator enforces, and the compliance route requires a
 *    learnerId. So here:
 *      - `recordConsentAffirmation` captures the versioned adult decision
 *        BEFORE any learner data exists or is transmitted (a local, versioned
 *        affirmation — clearly labeled as such, never presented as a server
 *        row);
 *      - `createConsentedLearner` materializes learner + server consent grant
 *        as ONE logical operation, and is idempotent across retries so a
 *        failed grant can be retried without minting duplicate learners.
 *    The machine invariant is unchanged: no learner-write step advances
 *    without the affirmation, and no AI/tutoring touches the learner before
 *    the server row exists (the orchestrator enforces that server-side).
 *
 * 2. NO SESSION WRAPPERS. `startSupervisedSession` / `completeSupervisedSession`
 *    are gone: the first activity is the EXISTING server-authoritative
 *    adaptive warm-up runner (screens/Baseline.tsx — already parent-context
 *    capable; the legacy Onboarding hosts it), which owns its own session
 *    lifecycle with a fail-closed finalize. Wrapping it in synthetic session
 *    ids would have been the exact "mocked production API" the DoD forbids.
 */

export interface PolicyVersions {
  /** Human-readable revision dates from the shipped legal publication registry. */
  privacy: string;
  coppa: string;
}

/**
 * The versioned adult affirmation captured BEFORE any learner exists.
 * `affirmationId` is a client-generated identifier for audit correlation —
 * it is NOT a server row id and is never shown as one; the server consent row
 * id arrives from `createConsentedLearner`.
 */
export interface ConsentAffirmation {
  affirmationId: string;
  policyVersion: string;
  coppaVersion: string;
  authority: "parent" | "caregiver" | "professional";
  /**
   * The exact consent scope the adult agreed to on B2, granted verbatim at
   * learner creation. The one enrollment consent covers the AI use, so this
   * is `ai_tutoring,data_processing,third_party_ai` (product owner decision
   * 2026-12-03; there is no separate third-party-AI step).
   */
  scope: string;
  /** Version of the AI-use disclosure text shown on B2 (recorded in the evidenceRef). */
  disclosureVersion: string;
  affirmedAt: string;
}

export interface StarterPreview {
  /** Growth-framed strengths, server-derived (BrainProfile.superpowers). */
  strengths: string[];
  /** Support labels, server-derived (BrainProfile.supports). */
  supports: string[];
  /** The first adapted activity — the existing warm-up runner at grade band. */
  firstActivity: { id: string; tutorKey: string; estMinutes: number };
  provisional: true;
}

export interface ActivationApiClient {
  /** Policy versions from the SHIPPED legal publication registry (real data). */
  getCurrentPolicyVersions(): Promise<PolicyVersions>;

  /** Capture the versioned adult decision. LOCAL — transmits nothing. */
  recordConsentAffirmation(args: {
    authority: "parent" | "caregiver" | "professional";
  }): Promise<ConsentAffirmation>;

  /**
   * Learner + server consent grant as one logical, retry-idempotent
   * operation. Throws when either half fails; on retry after a failed grant
   * the already-created learner is reused, never duplicated.
   * `duplicateOf` reports an existing same-named learner on the roster so the
   * G2 screen can offer to use it instead.
   */
  createConsentedLearner(args: {
    nickname: string;
    /** Exact enrolled grade (EXACT_GRADES). */
    grade: string;
    affirmation: ConsentAffirmation;
  }): Promise<{ learnerId: string; consentRowId: string; duplicateOf?: string }>;

  /** C2 priorities → the REAL `goals` assessment section (canonical ids). */
  setLearnerPriorities(learnerId: string, goalIds: string[]): Promise<void>;

  /** C3 access prefs → the REAL `accommodations` assessment section. */
  setLearnerAccessPrefs(
    learnerId: string,
    prefs: { reducedMotion: boolean; readAloud: boolean; softAudio: boolean; extraTime: boolean },
  ): Promise<void>;

  /** C4 snapshot answer → the REAL `${section}.${field}` assessment write. */
  submitSnapshotAnswer(args: {
    learnerId: string;
    section: string;
    field: string;
    value: string | string[];
  }): Promise<void>;

  /** D1 kick-off: submit the (partial) assessment so the profile derive has input. */
  requestStarterPreview(learnerId: string): Promise<void>;

  /** D2 read: the REAL derived profile (never fabricated client-side). */
  getStarterPreview(learnerId: string): Promise<
    | { status: "generating" }
    | { status: "ready"; preview: StarterPreview }
    | { status: "failed" }
  >;

  /**
   * F1 Free: server-confirmed free activation (billing-svc). `learnerId`
   * names the child the choice is for — billing-svc decides "already
   * covered?" per learner, so a sibling's paid plan never blocks it (P05).
   * Rejects with `AlreadyCoveredError` when the server confirms THIS learner
   * already holds a live paid/sponsored plan (nothing was changed), and with
   * a plain error on any other failure.
   */
  activateFree(learnerId?: string): Promise<void>;

  /**
   * F1 pre-check: an existing subscriber must never be re-sold (journey 4).
   * Only an explicit Free or a LIVE paid/sponsored plan resolves the step: a
   * lapsed plan is served as Free and the parent still makes the choice.
   */
  getResolvedPlan(learnerId: string): Promise<"free" | "pro" | "premium" | "enterprise" | null>;
}

export type CoveringPlan = "pro" | "premium" | "enterprise";

/**
 * Free was NOT applied because the server confirmed this learner is already
 * covered by `plan` (billing-svc `SUBSCRIPTION_ACTIVE` decided for this
 * learner, or a fresh read of this learner's plan). A state answer, not a
 * failure: the plan step renders its "already on a plan" surface (journey 4)
 * instead of the generic failure copy, and nothing paid was downgraded.
 */
export class AlreadyCoveredError extends Error {
  readonly code = "SUBSCRIPTION_ACTIVE";
  readonly plan: CoveringPlan;
  constructor(plan: CoveringPlan) {
    super(`learner already covered by ${plan}`);
    this.name = "AlreadyCoveredError";
    this.plan = plan;
  }
}

export function isCoveringPlan(value: unknown): value is CoveringPlan {
  return value === "pro" || value === "premium" || value === "enterprise";
}

/** Poll the preview with honest budgets: delayed after 45 s, never fake-ready. */
export async function pollStarterPreview(
  api: Pick<ActivationApiClient, "getStarterPreview">,
  learnerId: string,
  opts: { delayedAfterMs?: number; intervalMs?: number; signal?: { aborted: boolean } } = {},
): Promise<"ready" | "delayed" | "failed"> {
  const delayedAfter = opts.delayedAfterMs ?? 45_000;
  const interval = opts.intervalMs ?? 2_000;
  const started = Date.now();
  for (;;) {
    if (opts.signal?.aborted) return "delayed";
    const res = await api.getStarterPreview(learnerId);
    if (res.status === "ready") return "ready";
    if (res.status === "failed") return "failed";
    if (Date.now() - started >= delayedAfter) return "delayed";
    await new Promise((r) => setTimeout(r, interval));
  }
}
