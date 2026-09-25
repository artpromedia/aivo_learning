/**
 * Adult / post-secondary assessment capability (GL-A5-4 remainder — WS4).
 *
 * The vocabulary work (@aivo/scoring EXTENDED_GRADE_BANDS) made ADULT
 * expressible and made the K-12 delivery projection (ADULT→12) explicit at
 * its point of use — but the BASELINE never learned the distinction:
 * `parseGrade("ADULT")` returns null, a null grade means "no window, whole
 * bank in scope", and an adult learner was silently served the child K-12
 * instrument as if it measured adult ability. That is a capability
 * misrepresentation, not a degraded mode.
 *
 * This module makes adult support an EXPLICIT CAPABILITY STATE derived from
 * the actual item bank, never a hardcoded claim in either direction:
 *
 *   * An item qualifies as adult instrument content ONLY when it is
 *     authored with grade_band ADULT inside a FROZEN, human-APPROVED bank
 *     version (assessment_bank_versions.review_state = 'approved',
 *     frozen = true) — the same review workflow every bank version walks —
 *     AND the baseline can serve it as a scored academic item
 *     (`servesAsScoredAcademicItem`: a reviewed Speech / SEL task or content
 *     in another language is stored since migration 0297 but never served
 *     by that selection, so it never counts either). Nothing in the child
 *     bank ever counts toward adult coverage.
 *   * A subject is supported only when its adult item count reaches the
 *     SAME defensibility floor the K-12 readiness gate uses
 *     (MIN_ITEMS_IN_WINDOW), and the run floor additionally requires
 *     MIN_SUBJECTS_IN_WINDOW supported subjects — an adult run must meet
 *     the same evidentiary bar as a child run, not a lower one.
 *   * With no qualified adult content (the current state), the capability
 *     is UNSUPPORTED and the baseline REFUSES adult runs with this report
 *     rather than serving child items under an adult label. Adding real,
 *     properly sourced/reviewed/licensed instruments flips the state item
 *     by item — no code change, no flag.
 */
import { and, eq, inArray } from "drizzle-orm";
import { assessmentBankItems, assessmentBankVersions } from "@aivo/db";
import {
  MIN_ITEMS_IN_WINDOW,
  MIN_SUBJECTS_IN_WINDOW,
} from "./baseline-bank-readiness.js";
import { servesAsScoredAcademicItem } from "./assessment-bank-db.js";

/**
 * Grade-band spellings that denote an adult / post-secondary learner.
 * Deliberately explicit — an unrecognized band stays on the K-12 path with
 * its existing semantics rather than being guessed into adulthood.
 */
const ADULT_BAND_TOKENS = new Set([
  "adult",
  "post-secondary",
  "post_secondary",
  "postsecondary",
]);

export function isAdultGradeBand(raw: string | null | undefined): boolean {
  if (raw == null) return false;
  return ADULT_BAND_TOKENS.has(String(raw).trim().toLowerCase());
}

export interface AdultSubjectCoverage {
  subject: string;
  /** Adult-authored items in approved+frozen bank versions. */
  qualifiedItems: number;
  /** Reaches the same per-subject floor the K-12 readiness gate uses. */
  supported: boolean;
}

export interface AdultCapabilityReport {
  stage: "ADULT";
  /** True only when enough subjects reach the adult item floor. */
  supported: boolean;
  /** Typed reason when unsupported; null when supported. */
  reason: "no_qualified_adult_instrument" | "insufficient_adult_coverage" | null;
  /** Per-subject adult coverage, derived from the live bank. */
  subjects: AdultSubjectCoverage[];
  /** The floors a qualified adult instrument must meet (same as K-12). */
  requirements: {
    minItemsPerSubject: number;
    minSubjects: number;
    review: "frozen_and_approved_bank_version";
    gradeBand: "ADULT";
  };
}

/**
 * Compute the adult capability state from the live bank. Zero qualified
 * content yields an honest `unsupported` — never a fabricated instrument,
 * never a silent remap of the learner onto Grade-12 semantics.
 */
export async function adultCapabilityReport(db: unknown): Promise<AdultCapabilityReport> {
  const requirements: AdultCapabilityReport["requirements"] = {
    minItemsPerSubject: MIN_ITEMS_IN_WINDOW,
    minSubjects: MIN_SUBJECTS_IN_WINDOW,
    review: "frozen_and_approved_bank_version",
    gradeBand: "ADULT",
  };

  const anyDb = db as any;
  const servableVersions: Array<{ id: string }> = await anyDb
    .select({ id: assessmentBankVersions.id })
    .from(assessmentBankVersions)
    .where(
      and(
        eq(assessmentBankVersions.frozen, true),
        eq(assessmentBankVersions.reviewState, "approved"),
      ),
    );
  if (servableVersions.length === 0) {
    return { stage: "ADULT", supported: false, reason: "no_qualified_adult_instrument", subjects: [], requirements };
  }

  const adultItems: Array<{
    subject: string;
    gradeBand: string | null;
    measure: string | null;
    contentLanguage: string | null;
  }> = await anyDb
    .select({
      subject: assessmentBankItems.subject,
      gradeBand: assessmentBankItems.gradeBand,
      measure: assessmentBankItems.measure,
      contentLanguage: assessmentBankItems.contentLanguage,
    })
    .from(assessmentBankItems)
    .where(
      inArray(
        assessmentBankItems.bankVersionId,
        servableVersions.map((v) => v.id),
      ),
    );

  const countsBySubject = new Map<string, number>();
  for (const item of adultItems) {
    if (!isAdultGradeBand(item.gradeBand) || !servesAsScoredAcademicItem(item)) continue;
    countsBySubject.set(item.subject, (countsBySubject.get(item.subject) ?? 0) + 1);
  }

  const subjects: AdultSubjectCoverage[] = [...countsBySubject.entries()]
    .map(([subject, qualifiedItems]) => ({
      subject,
      qualifiedItems,
      supported: qualifiedItems >= MIN_ITEMS_IN_WINDOW,
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject));

  const supportedSubjects = subjects.filter((s) => s.supported).length;
  if (subjects.length === 0) {
    return { stage: "ADULT", supported: false, reason: "no_qualified_adult_instrument", subjects, requirements };
  }
  if (supportedSubjects < MIN_SUBJECTS_IN_WINDOW) {
    return { stage: "ADULT", supported: false, reason: "insufficient_adult_coverage", subjects, requirements };
  }
  return { stage: "ADULT", supported: true, reason: null, subjects, requirements };
}
