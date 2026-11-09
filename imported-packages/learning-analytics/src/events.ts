/**
 * AIVO Evidence Program — the normalised event row the analytics models read,
 * and the boundary between CLIENT SIGNALS and SERVER-CONFIRMED OUTCOMES.
 *
 * The learner-safe WIRE contract (the closed name/prop vocabulary the client
 * emits) is owned by apps/web/src/lib/learner-analytics.ts and shared with
 * native. This package does not re-declare that vocabulary authoritatively — a
 * second copy would drift. It declares only:
 *   - the shape of a row AFTER the server has attached the pseudonymous keys
 *     and cohort dimensions (the analytics models never see a learner id);
 *   - the subset of event names the models depend on (EVIDENCE_EVENT_NAMES),
 *     cross-checked against the wire contract by a test in apps/web that can
 *     import both;
 *   - which outcomes are SERVER-AUTHORITATIVE and therefore may never be
 *     counted from a client event.
 */
import type { CohortDimensions } from "./cohorts.js";

/**
 * One analytics event, as the models consume it. Note what is absent: no
 * learner id, no tenant id, no device id, no raw timing. Identity has been
 * replaced by two pseudonyms the aggregation layer derives server-side:
 *
 *  - `sessionKey`: a rotating pseudonymous per-session id, HMAC(learnerId,
 *    sessionDate, rotating_salt). Rows cannot be joined across salt epochs.
 *  - `cohortKey`: a stable pseudonym, HMAC(learnerId, retention_salt), held in
 *    a separate keyed table readable only by the aggregation job and used ONLY
 *    for week-over-week retention. Deleting a learner deletes the cohort key,
 *    which irreversibly breaks all longitudinal linkage.
 */
export interface LearningEventRow {
  /** Wire event name (a member of the learner-analytics vocabulary). */
  name: string;
  /** Client occurrence time, ISO-8601. */
  occurredAt: string;
  /** Server receive time, ISO-8601. The freshness anchor; never a client claim. */
  serverAt: string;
  /** Rotating pseudonymous per-session id. Never a learner id. */
  sessionKey: string;
  /** Stable pseudonymous per-learner retention key. Never a learner id. */
  cohortKey: string;
  /** Server-attached cohort dimensions. Never client-asserted. */
  cohort: CohortDimensions;
  /** Validated closed-vocabulary props. */
  props: Record<string, string | number>;
}

/**
 * The event names the analytics models in this package depend on. This is a
 * documented dependency surface, NOT the authoritative vocabulary (that is the
 * wire contract). apps/web/src/lib/__tests__ cross-checks that every name here
 * exists in LEARNER_EVENT_NAMES, so a model can never depend on an event the
 * client cannot emit, and the wire contract can never drop one a model needs.
 */
export const EVIDENCE_EVENT_NAMES = [
  // session frame
  "learner_session_started",
  "learner_session_ended",
  "session_resumed",
  "resume_failed",
  // activity lifecycle
  "mission_shown",
  "mission_started",
  "lesson_started",
  "lesson_resumed",
  "lesson_completed",
  "lesson_abandoned",
  "current_stage",
  "baseline_started",
  "baseline_saved",
  "baseline_finalized",
  "response_submitted",
  "first_success",
  "repeated_error_loop",
  // support & regulation
  "support_shown",
  "support_used",
  "break_requested",
  "break_started",
  "break_completed",
  "break_returned",
  "regulation_choice",
  // agency
  "recommendation_reason_shown",
  "recommendation_accepted",
  "recommendation_rejected",
  "interest_opt_out",
  // adult intervention
  "adult_rescue",
  // explainer
  "explainer_played",
  "explainer_skipped",
  "explainer_fallback",
  // transport honesty
  "offline_state",
  "reconciliation_state",
  // accessibility
  "accessibility_method",
  "at_active",
  "at_failure",
  "safe_unknown_entered",
  "safe_unknown_recovered",
  // focus safety
  "focus_capability",
  "focus_engage",
  "focus_degrade",
  "focus_release",
  "focus_recovery",
] as const;
export type EvidenceEventName = (typeof EVIDENCE_EVENT_NAMES)[number];

/* -------------------------------------------------------------------------- */
/*                     Client signal vs server-owned outcome                  */
/* -------------------------------------------------------------------------- */

/**
 * Outcomes that are established ONLY by a server-confirmed record, NEVER by a
 * client event. A client `lesson_completed` event means "the learner's device
 * believes it finished a lesson" — it is a signal to be reconciled, not a
 * completion to be counted. The authoritative record lives in the owning
 * service (a settled lesson run, a finalized baseline, a submitted assessment,
 * a verified Focus release, a persisted preference). The analytics models count
 * outcomes from those confirmations, delivered through the outbox, and treat
 * the matching client event only as a UX signal (e.g. perceived-latency,
 * abandonment) — never as the outcome itself.
 *
 * This is the mission's server-authority requirement made structural: a metric
 * declared server-authoritative in metrics.ts cannot be satisfied by a client
 * event, and countServerOutcome() below is the only path to increment it.
 */
export const SERVER_AUTHORITATIVE_OUTCOMES = [
  "lesson_completed",
  "baseline_finalized",
  "assessment_submitted",
  "focus_release_verified",
  "preference_saved",
] as const;
export type ServerAuthoritativeOutcome = (typeof SERVER_AUTHORITATIVE_OUTCOMES)[number];

/**
 * A server-confirmed outcome, delivered from an owning service through the
 * outbox. It carries the same pseudonymous keys and cohort as an event row so
 * the aggregation joins cleanly, plus the authoritative kind. It NEVER
 * originates on a client.
 */
export interface ServerOutcomeRecord {
  kind: ServerAuthoritativeOutcome;
  /** Server confirmation time, ISO-8601. The only time that counts. */
  confirmedAt: string;
  sessionKey: string;
  cohortKey: string;
  cohort: CohortDimensions;
  /** Bounded closed-vocabulary attributes (e.g. evidenceChannel). */
  attributes: Record<string, string | number>;
}

export function isServerAuthoritativeOutcome(v: string): v is ServerAuthoritativeOutcome {
  return (SERVER_AUTHORITATIVE_OUTCOMES as readonly string[]).includes(v);
}

/**
 * The single guard the aggregation layer uses to refuse counting a client
 * event as a server-owned outcome. Given an event name that LOOKS like an
 * outcome and the fact of where it came from, returns whether it may be
 * counted as that outcome. A client-sourced `lesson_completed` returns false.
 */
export function mayCountAsOutcome(
  outcome: ServerAuthoritativeOutcome,
  source: "client_event" | "server_outbox",
): boolean {
  return source === "server_outbox" && isServerAuthoritativeOutcome(outcome);
}
