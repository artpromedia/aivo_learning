/**
 * CC5 / D1: the learner's support profile as learning-svc reads it.
 *
 * `learners.support_profile` (DB-03, migration 0481) is written only after
 * `learnerSupportProfileSchema` validates it, so a row that no longer parses
 * is damaged, not a new shape. Such a row is treated as having no profile:
 * the caller falls back to the legacy level, which after CX1 never caps
 * choices, reading, pacing or mastery, and logs the learner so the row can
 * be repaired. A profile whose `learnerId` names another learner is refused
 * the same way.
 */
import { learnerSupportProfileSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { supportPresentationFor, type LearnerSupportProfile, type SupportPresentation } from "@aivo/pedagogy";
import { umbrellaSubjectKeys } from "@aivo/scoring";

export type StoredSupportProfile =
  | { state: "present"; profile: LearnerSupportProfile }
  | { state: "absent" }
  | { state: "invalid"; reason: "schema" | "learner_mismatch" };

export function readStoredSupportProfile(raw: unknown, learnerId: string): StoredSupportProfile {
  if (raw == null) return { state: "absent" };
  const parsed = learnerSupportProfileSchema.safeParse(raw);
  if (!parsed.success) return { state: "invalid", reason: "schema" };
  const profile = parsed.data as unknown as LearnerSupportProfile;
  if (profile.learnerId !== learnerId) return { state: "invalid", reason: "learner_mismatch" };
  return { state: "present", profile };
}

export function supportProfileOrNull(stored: StoredSupportProfile): LearnerSupportProfile | null {
  return stored.state === "present" ? stored.profile : null;
}

export interface LessonSupportInput {
  /** The lesson's subject as learning-svc names it, e.g. a tutor domain ("Reading & Writing"). */
  subject: string;
  supportProfile?: LearnerSupportProfile | null;
  /** Legacy `functioning_level_profile.level`; read only when there is no profile. */
  functioningLevel?: string | null;
  /** Accommodations an adult chose (IEP, 504 or parent), as tokens. */
  adultAccommodations?: readonly string[];
}

export interface LessonSupport {
  /** One presentation per canonical subject the lesson covers. */
  parts: SupportPresentation[];
  /** Narration is shortened when any part of the subject needs short text. */
  shortText: boolean;
  /**
   * Text recall checks are offered only when every part of the subject is
   * placed at a grade level (or has no early learning target). An early
   * learning target is observed, not tested on recall of text.
   */
  recallGradable: boolean;
}

/**
 * The support presentation for a lesson's subject. An umbrella subject such
 * as "Reading & Writing" covers more than one profile key; each is read on
 * its own and the lesson takes the more supportive answer.
 */
export function lessonSupportFor(input: LessonSupportInput): LessonSupport {
  const keys = umbrellaSubjectKeys(input.subject);
  const parts = (keys.length ? keys : [input.subject]).map((subject) =>
    supportPresentationFor({
      supportProfile: input.supportProfile ?? null,
      subject,
      adult: { accommodations: input.adultAccommodations ?? [] },
      legacyFunctioningLevel: input.functioningLevel ?? null,
    }),
  );
  return {
    parts,
    shortText: parts.some((p) => p.shortText),
    recallGradable: parts.every((p) => p.recallGradable),
  };
}
