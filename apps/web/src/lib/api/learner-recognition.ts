/**
 * Learner recognition client (design handoff D6, boards 3d and 3e).
 *
 * One family-svc read backs the whole surface:
 *
 *   GET /api/family/learners/:learnerId/recognition
 *       -> { learnerId, wins: [{ kind, evidenceKey, at }], quietMode }
 *
 * Transport is single-tree on purpose. The sibling learner clients use the
 * F-10 `dual` helper because their learning-svc routes have an in-process
 * mirror under /api/lesson-shell/*; recognition has no such twin, so a failure
 * is reported as a failure (the posture getQuizSession and the interest
 * controls already take). There is no local synthesis path and there must
 * never be one: every win on this surface exists because a row exists, and a
 * client that could invent one would be inventing praise.
 *
 * THREE RULES THIS MODULE ENFORCES.
 *
 *  1. NOTHING IS DERIVED CLIENT SIDE. `wins` is rendered as sent. A kind this
 *     build does not know is DROPPED rather than guessed into a neighbour, and
 *     an `at` the service could not read stays null, so the row renders with
 *     no date instead of with today's.
 *  2. NO STREAK VOCABULARY CROSSES THIS BOUNDARY. The service already excludes
 *     the streak badge keys from the payload; this file adds no counter, no
 *     "days in a row" and no countdown of its own. The streak remains a
 *     private datum adults read through the separate rewards endpoint.
 *  3. QUIET IS A STORED PREFERENCE, NOT A PAGE STATE. The toggle writes
 *     `quietCelebration` through the same assessment-svc route My Learning
 *     Setup writes, so a choice made here follows the learner into the lesson
 *     shell and onto their other devices.
 */
import type { Result } from "@/lib/contracts/types";
import { KnowledgeCollectionSchema, type KnowledgeCollection } from "@aivo/tutor-surface-protocol";
import { jsonCall } from "./lesson-shell";
import { getLearnerPreferences, saveLearnerPreferences } from "./learner-preferences";
import type { LearnerPreferencesWrite } from "./learner-preferences";

/* -------------------------------------------------------------------------- */
/*                                  The wins                                  */
/* -------------------------------------------------------------------------- */

/**
 * What a win can be about. Closed set, mirrored from family-svc's
 * RECOGNITION_KINDS. Deliberately wider than "finished things": the point of
 * D6 is that trying again, revising, asking for what you need and using a
 * support are recognised alongside mastery.
 */
export const RECOGNITION_KINDS = [
  "effort",
  "revision",
  "self_advocacy",
  "support_use",
  "persistence",
  "independence",
  "mastery",
  "personal_goal",
] as const;
export type RecognitionKind = (typeof RECOGNITION_KINDS)[number];

export function isRecognitionKind(value: unknown): value is RecognitionKind {
  return typeof value === "string" && (RECOGNITION_KINDS as readonly string[]).includes(value);
}

/**
 * One recognised thing.
 *
 * `evidenceKey` names the row this came from (a closed machine key, never
 * prose), so the surface can say what actually happened rather than
 * paraphrasing it. A key this build has no words for renders as the kind
 * alone: a missing detail line is honest, an invented one is not.
 *
 * `at` is null whenever the service could not read a timestamp. Null means the
 * row shows no date at all.
 */
export interface RecognitionWin {
  kind: RecognitionKind;
  evidenceKey: string;
  at: string | null;
}

export interface RecognitionPayload {
  collection?: KnowledgeCollection;
  learnerId: string;
  wins: RecognitionWin[];
  /** The learner's stored quietCelebration preference, as the service read it. */
  quietMode: boolean;
}

const RECOGNITION_PATH = "/api/bff/family/api/family/learners";

/**
 * The learner's wins. Readable by the learner themself and by the adults
 * already on the shared family read union; the service, not this file, is the
 * authority on that.
 */
export async function getLearnerRecognition(learnerId: string): Promise<Result<RecognitionPayload>> {
  const result = await jsonCall<RecognitionPayload>(
    `${RECOGNITION_PATH}/${encodeURIComponent(learnerId)}/recognition`,
    undefined,
    undefined,
    "RECOGNITION",
  );
  if (result.status !== "success" || !result.data) return result;
  const { collection, ...data } = result.data;
  const parsed = KnowledgeCollectionSchema.safeParse(collection);
  return { ...result, data: { ...data, ...(parsed.success ? { collection: parsed.data } : {}) } };
}

/**
 * Keep only the rows this build can name truthfully.
 *
 * An unknown kind is dropped rather than mapped to a neighbour, and a row with
 * no kind at all is not a win. Order is preserved: the service already sorted
 * newest first, and re-sorting on a client clock would move rows whose `at` is
 * null.
 */
export function usableWins(payload: RecognitionPayload | undefined | null): RecognitionWin[] {
  const rows = payload?.wins;
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is RecognitionWin => !!row && isRecognitionKind(row.kind));
}

/* -------------------------------------------------------------------------- */
/*                            The quiet preference                            */
/* -------------------------------------------------------------------------- */

/**
 * Age bands whose celebrations start quiet (HANDOFF section 2: the 9-12 band
 * gets the 3e list, no mascot voice, quiet celebrations default ON).
 *
 * This is a DEFAULT, not a rule. It applies only while the learner has stored
 * no preferences at all; the moment they save one, their own value wins in
 * both directions, so a scholar who wants the confetti can have it.
 */
export const QUIET_BY_DEFAULT_BANDS: readonly string[] = ["g912"];

/**
 * What the learner has actually chosen.
 *
 * `null` is a third state and it matters: it means "this learner has never
 * saved a preference", which is the only situation in which a band default may
 * speak for them. `false` means they chose celebrations, and no band default
 * may override that.
 */
export type StoredQuietCelebration = boolean | null;

/**
 * Read the stored choice.
 *
 * assessment-svc answers `{ prefs: null }` for a learner with no stored row
 * and a COMPLETE profile for one with a row (the write merges over the
 * contract defaults), so "has a row" is the honest test for "has chosen".
 * A learner who saved any other preference has therefore chosen a
 * quietCelebration value too, which is exactly the semantics My Learning Setup
 * writes with.
 */
export async function getStoredQuietCelebration(
  learnerId: string,
): Promise<Result<{ stored: StoredQuietCelebration }>> {
  const read = await getLearnerPreferences(learnerId);
  if (read.status !== "success") {
    return { status: read.status, error: read.error };
  }
  const prefs = read.data?.prefs ?? null;
  return { status: "success", data: { stored: prefs === null ? null : prefs.quietCelebration === true } };
}

/**
 * Persist the choice through the same route My Learning Setup uses.
 *
 * `quietCelebration` is not one of the fields an adult can require (the floor
 * covers readAloud, visualSupports, breakReminders, reducedMotion and
 * highContrast), so this write is never refused for approval. It can still
 * fail on transport, and a failure is returned as a failure: the caller puts
 * the control back where it was and says so, because a celebration setting
 * that reads as saved and is not would surprise the learner on the next
 * lesson, which is the whole thing quiet mode exists to prevent.
 */
export function setQuietCelebration(
  learnerId: string,
  quietCelebration: boolean,
): Promise<Result<LearnerPreferencesWrite>> {
  return saveLearnerPreferences(learnerId, { quietCelebration });
}

export interface ResolveQuietCelebrationInput {
  /** The learner's own choice, or null when they have never made one. */
  stored: StoredQuietCelebration;
  /** "Just for today" from the session layer. Only ever adds quiet. */
  session?: boolean;
  /** The age register in use, for the band default. */
  ageBand: string | null | undefined;
}

/**
 * Resolve the effective celebration mode.
 *
 * Precedence, strongest first:
 *   1. a live session choice, which can only ever ADD quiet (D4's session
 *      layer never writes `false` over anything);
 *   2. the learner's own stored value, in both directions;
 *   3. the band default, and only when nothing is stored.
 *
 * There is no fourth branch. An unresolved read leaves `stored` null, which
 * lands on the band default rather than on confetti: an unknown preference is
 * never a reason to start an animation a learner may not want.
 */
export function resolveQuietCelebration(input: ResolveQuietCelebrationInput): boolean {
  if (input.session === true) return true;
  if (input.stored !== null && input.stored !== undefined) return input.stored;
  return QUIET_BY_DEFAULT_BANDS.includes(input.ageBand ?? "");
}
