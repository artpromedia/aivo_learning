/**
 * Learner interest controls client (design handoff D3).
 *
 * Two family-svc routes, both LEARNER-token only. There is no learnerId in
 * either request: the service resolves the learner from the session, so a
 * learner can only ever read and act on themself. A parent or teacher token
 * gets a 403 here by design; the adult intake surface is the separate
 * parent-only CRUD at /api/family/interests/:learnerId, which this file does
 * not touch.
 *
 * Transport is single-tree on purpose. The sibling learner clients use the
 * F-10 `dual` helper because learning-svc routes have an in-process mirror
 * under /api/lesson-shell/*; interest controls have no such twin, so a
 * failure is reported as a failure (same shape as getQuizSession in
 * ./learner-home). Nothing here invents an interest list: a read the service
 * could not answer renders no interest personalization at all, which is the
 * correct answer, because theming content with a list we are guessing at is
 * exactly the harm the stop control exists to prevent.
 *
 * THE ACTION RESPONSE IS THE NEW LIST. POST returns the identical payload the
 * GET returns, already re-ranked, so callers render straight from it and never
 * re-fetch. That round trip is what makes "stop" visible immediately.
 */
import type { Result } from "@/lib/contracts/types";
import { jsonCall } from "./lesson-shell";

/** The four controls board 1g offers. Closed set, mirrored from family-svc. */
export const LEARNER_INTEREST_ACTIONS = ["use", "not_today", "swap", "stop"] as const;
export type LearnerInterestAction = (typeof LEARNER_INTEREST_ACTIONS)[number];

/** Persisted control state. An expired pause reads back as "active". */
export const LEARNER_INTEREST_STATES = ["active", "paused", "stopped"] as const;
export type LearnerInterestState = (typeof LEARNER_INTEREST_STATES)[number];

/**
 * Honest attribution of who put an interest on the list, 1:1 with the signal
 * source that dominates its score. There is deliberately no "we think you
 * will like it" code, so no surface may render copy for one.
 */
export const INTEREST_REASON_CODES = [
  "caregiver_pick",
  "self_pick",
  "iep_signal",
  "engagement",
  "system_default",
] as const;
export type InterestReasonCode = (typeof INTEREST_REASON_CODES)[number];

/** Narrowing guard, so an unrecognised future code renders no attribution. */
export function isInterestReasonCode(value: unknown): value is InterestReasonCode {
  return typeof value === "string" && (INTEREST_REASON_CODES as readonly string[]).includes(value);
}

/** One row of the list the learner sees and controls. */
export interface LearnerInterestEntry {
  slug: string;
  state: LearnerInterestState;
  /** ISO timestamp the pause lifts. Null when no pause is live. */
  pausedUntil: string | null;
  /**
   * True when this interest may currently theme examples. False covers three
   * different situations that all look the same to a learner: stopped, live
   * paused, and blocked by an avoid signal an adult recorded.
   */
  active: boolean;
  reasonCode: InterestReasonCode | null;
}

/** Engine scoring, passed through verbatim. Stopped and paused slugs are absent. */
export interface LearnerScoredInterest {
  slug: string;
  score: number;
  blocked: boolean;
  signalCount: number;
  reasonCode: InterestReasonCode;
}

/** The one interest the engine would theme with right now, or null. */
export interface LearnerInterestTheme {
  slug: string;
  label: string;
  reasonCode: InterestReasonCode | null;
}

export interface LearnerInterestsPayload {
  learnerId: string;
  interests: LearnerInterestEntry[];
  scored: LearnerScoredInterest[];
  topTheme: LearnerInterestTheme | null;
}

const BASE = "/api/bff/family/api/family/learner/interests";

/**
 * The learner's own interest list. LEARNER session only.
 *
 * Callers must gate this read on a KNOWN presentation resolution: interest
 * personalization waits until identity integrity is established, so a
 * cached_safe or safe_unknown surface should not ask for it at all.
 */
export function getLearnerInterests(): Promise<Result<LearnerInterestsPayload>> {
  return jsonCall<LearnerInterestsPayload>(BASE, undefined, undefined, "INTEREST");
}

/**
 * Apply one of the four controls and get the whole re-ranked list back.
 *
 * Render the response. Do not re-fetch: the response IS the post-action state,
 * and treating it as such is what makes a stop take effect in the same frame.
 * A failure is a failure: the caller keeps the list it already had and says
 * nothing changed, because claiming a control landed when it did not is the
 * worst possible lie on this particular surface.
 */
export function actOnLearnerInterest(
  slug: string,
  action: LearnerInterestAction,
): Promise<Result<LearnerInterestsPayload>> {
  return jsonCall<LearnerInterestsPayload>(
    `${BASE}/${encodeURIComponent(slug)}/action`,
    { action },
    "POST",
    "INTEREST",
  );
}

/**
 * The interest that may theme examples right now, or null.
 *
 * topTheme is the engine's pick over the already-filtered candidate set, but
 * the entry list is the authority on whether a slug is usable: a slug an adult
 * blocked is reported stopped even with no control row of its own. Requiring
 * BOTH means the surface can never say "examples use trains" about an interest
 * the runtime has been told to leave alone.
 */
export function usableInterestTheme(
  payload: LearnerInterestsPayload | undefined | null,
): LearnerInterestTheme | null {
  const theme = payload?.topTheme;
  if (!theme || typeof theme.slug !== "string" || typeof theme.label !== "string") return null;
  if (theme.label.length === 0) return null;
  const entry = payload?.interests.find((row) => row.slug === theme.slug);
  // No entry at all means the list and the pick disagree; the pick loses.
  if (!entry || !entry.active) return null;
  return theme;
}

/** The control row for a slug, so a sheet can render its real state. */
export function interestEntryFor(
  payload: LearnerInterestsPayload | undefined | null,
  slug: string,
): LearnerInterestEntry | null {
  return payload?.interests.find((row) => row.slug === slug) ?? null;
}
