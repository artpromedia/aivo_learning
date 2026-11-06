/**
 * Parent / student consent for one whole-learner topic — pure, fail closed.
 *
 * Inputs are the facts the readers load (`./read.ts`): the ledger rows for
 * `whole_learner.<topic>` on the learner, the active district version, and
 * the learner's age. The evaluation answers two questions:
 *
 *   `evaluateConsent`  → the state the parent (or, after rights transfer, the
 *                        student) screen shows: the client's
 *                        WholeLearnerConsentState, or "not_offered";
 *   `consentSatisfied` → may the learner be SERVED the topic right now
 *                        (design §4 condition 5)?
 *
 * Both come from one decision (`evaluateConsentDecision`) so the screen never
 * shows a state the resolver would not honour. The rules:
 *
 *   • A row counts only when bound to the ACTIVE district version
 *     (`policyVersion === activeVersionId`): parents re-consent on every new
 *     version. A grant must be granted, unrevoked and inside its effective
 *     window.
 *   • Opt-in modes: served only on such a grant.
 *   • Notice / opt-out mode: served only when the version's parent notice was
 *     dispatched at least `noticeLeadDays` ago and no opt-out stands. No
 *     notice on record (`noticeDispatchedAt` null) ⇒ not served. An explicit
 *     bound grant also serves. Any opt-out row (granted=false) newer than the
 *     latest grant stands regardless of version.
 *   • Rights transfer: once the learner's age reaches `rightsTransferAge`
 *     only rows recorded by the student (`actorRole: "learner"`) count; the
 *     guardian's view reads "rights_transferred". Before transfer only
 *     non-student rows count. An unknown age with a transfer age on the rule
 *     is never served (the guardian's state is still computed for display).
 *   • `not_permitted`, no active version, or a topic not offered ⇒
 *     "not_offered" and never served.
 */
import { isOptInConsentMode, type WholeLearnerConsentMode, type WholeLearnerConsentState } from "./vocab.js";

/** The subset of a `consents` row the evaluation reads (drizzle rows satisfy it). */
export interface WholeLearnerConsentRowLike {
  consentType?: string | null;
  granted: boolean;
  actorRole: string | null;
  policyVersion: string | null;
  effectiveFrom?: Date | string | null;
  effectiveUntil?: Date | string | null;
  revokedAt: Date | string | null;
  createdAt: Date | string;
}

export const WHOLE_LEARNER_LEARNER_ACTOR_ROLE = "learner";

export interface WholeLearnerConsentEvaluationInput {
  /** The topic is enabled for the learner's grade band under an active version with active packs. */
  offered: boolean;
  /** The active version's consent mode for the topic (null when not offered). */
  mode: WholeLearnerConsentMode | null;
  /** Every `whole_learner.<topic>` row for the learner (any order, any version). */
  rows: readonly WholeLearnerConsentRowLike[];
  /** `district_whole_learner_policies.id` of the active version. */
  activeVersionId: string | null;
  /** The active version's `effective_from`. */
  activatedAt: Date | string | null;
  /** The active version's `notice_dispatched_at` (null until the notice pipeline ships). */
  noticeDispatchedAt: Date | string | null;
  noticeLeadDays: number;
  /** Whole years; null when the date of birth is unknown. */
  learnerAgeYears: number | null;
  /** The resolved floor's `rightsTransferAge`; null when no pack sets one. */
  rightsTransferAge: number | null;
  now?: Date;
  /** Whose screen the state is for; the serving decision is viewer-independent. */
  viewer?: "guardian" | "learner";
}

export type WholeLearnerConsentReason =
  | "not_offered"
  | "mode_not_permitted"
  | "granted"
  | "no_decision"
  | "grant_not_bound_to_version"
  | "grant_revoked"
  | "grant_not_effective"
  | "opted_out"
  | "version_not_activated"
  | "notice_not_dispatched"
  | "notice_lead_time_pending"
  | "included"
  | "age_unknown";

export interface WholeLearnerConsentDecision {
  state: WholeLearnerConsentState | "not_offered";
  satisfied: boolean;
  reason: WholeLearnerConsentReason;
  rightsTransferred: boolean;
  /** The row the decision rests on, when one does. */
  row: WholeLearnerConsentRowLike | null;
}

const DAY_MS = 86_400_000;

function toDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** A grant is temporally active at `at` (expiry is not revocation — both gates apply). */
export function consentRowEffectiveAt(row: Pick<WholeLearnerConsentRowLike, "effectiveFrom" | "effectiveUntil">, at: Date): boolean {
  const from = toDate(row.effectiveFrom);
  const until = toDate(row.effectiveUntil);
  if (from && at < from) return false;
  if (until && at >= until) return false;
  return true;
}

/** Whole years from a date of birth (a `learners.date_of_birth` value) to `asOf`; null when unknown. */
export function ageInYears(dateOfBirth: Date | string | null | undefined, asOf: Date = new Date()): number | null {
  const dob = toDate(dateOfBirth);
  if (!dob) return null;
  let age = asOf.getUTCFullYear() - dob.getUTCFullYear();
  const mDiff = asOf.getUTCMonth() - dob.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && asOf.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

function latestOf(rows: readonly WholeLearnerConsentRowLike[]): WholeLearnerConsentRowLike | null {
  let best: WholeLearnerConsentRowLike | null = null;
  let bestAt = -Infinity;
  for (const row of rows) {
    const at = toDate(row.createdAt)?.getTime() ?? -Infinity;
    if (!best || at >= bestAt) {
      best = row;
      bestAt = at;
    }
  }
  return best;
}

function boundGrant(row: WholeLearnerConsentRowLike | null, activeVersionId: string, now: Date): WholeLearnerConsentReason {
  if (!row) return "no_decision";
  if (row.policyVersion !== activeVersionId) return "grant_not_bound_to_version";
  if (!row.granted || row.revokedAt != null) return "grant_revoked";
  if (!consentRowEffectiveAt(row, now)) return "grant_not_effective";
  return "granted";
}

/** The one decision both the screen state and the serving check derive from. */
export function evaluateConsentDecision(input: WholeLearnerConsentEvaluationInput): WholeLearnerConsentDecision {
  const now = input.now ?? new Date();
  const viewer = input.viewer ?? "guardian";
  const notOffered = (reason: WholeLearnerConsentReason): WholeLearnerConsentDecision => ({
    state: "not_offered",
    satisfied: false,
    reason,
    rightsTransferred: false,
    row: null,
  });

  if (!input.offered || !input.mode || !input.activeVersionId) return notOffered("not_offered");
  if (input.mode === "not_permitted") return notOffered("mode_not_permitted");

  const transferAge = input.rightsTransferAge != null && Number.isFinite(input.rightsTransferAge) ? input.rightsTransferAge : null;
  const ageUnknown = transferAge != null && (input.learnerAgeYears == null || !Number.isFinite(input.learnerAgeYears));
  const rightsTransferred = transferAge != null && !ageUnknown && (input.learnerAgeYears as number) >= transferAge;

  const rows = input.rows.filter((r) =>
    rightsTransferred ? r.actorRole === WHOLE_LEARNER_LEARNER_ACTOR_ROLE : r.actorRole !== WHOLE_LEARNER_LEARNER_ACTOR_ROLE,
  );
  const latest = latestOf(rows);
  const activeVersionId = input.activeVersionId;

  // The guardian's screen for a learner whose rights transferred: the student decides now.
  const guardianLocked = rightsTransferred && viewer === "guardian";
  const finish = (
    state: WholeLearnerConsentState,
    satisfied: boolean,
    reason: WholeLearnerConsentReason,
    row: WholeLearnerConsentRowLike | null,
  ): WholeLearnerConsentDecision => ({
    state: guardianLocked ? "rights_transferred" : state,
    satisfied: satisfied && !ageUnknown,
    reason: satisfied && ageUnknown ? "age_unknown" : reason,
    rightsTransferred,
    row,
  });

  if (isOptInConsentMode(input.mode)) {
    const reason = boundGrant(latest, activeVersionId, now);
    const granted = reason === "granted";
    return finish(granted ? "granted" : "not_granted", granted, reason, latest);
  }

  // notice_opt_out
  if (latest && latest.granted === false) return finish("opted_out", false, "opted_out", latest);
  if (boundGrant(latest, activeVersionId, now) === "granted") return finish("granted", true, "granted", latest);

  const activatedAt = toDate(input.activatedAt);
  const dispatchedAt = toDate(input.noticeDispatchedAt);
  const lead = Number.isFinite(input.noticeLeadDays) && input.noticeLeadDays > 0 ? Math.floor(input.noticeLeadDays) : 0;
  if (!activatedAt) return finish("included_unless_opted_out", false, "version_not_activated", latest);
  if (!dispatchedAt) return finish("included_unless_opted_out", false, "notice_not_dispatched", latest);
  if (dispatchedAt.getTime() + lead * DAY_MS > now.getTime()) {
    return finish("included_unless_opted_out", false, "notice_lead_time_pending", latest);
  }
  return finish("included_unless_opted_out", true, "included", latest);
}

/** The state the viewer's screen shows for the topic. */
export function evaluateConsent(input: WholeLearnerConsentEvaluationInput): WholeLearnerConsentState | "not_offered" {
  return evaluateConsentDecision(input).state;
}

/** May the topic be served to the learner right now? Fail closed. */
export function consentSatisfied(input: WholeLearnerConsentEvaluationInput): boolean {
  return evaluateConsentDecision(input).satisfied;
}
