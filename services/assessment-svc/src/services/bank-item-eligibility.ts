/**
 * Item-level serving eligibility of a frozen bank item — the ONE place the
 * two selections' item filters live, so the snapshot builder
 * (assessment-bank-db.ts), the readiness answers (baseline-coverage.ts), the
 * reach guard (bank-version-reach.ts) and the operator inventory
 * (bank-inventory.ts) can never disagree about which items a snapshot may
 * hold, or about WHY an item is left out.
 *
 * Pure: no DB, no IO, no environment. (Version-level eligibility — frozen,
 * review-approved, not narrower than the serving default — is decided by
 * `selectServingBankVersion` in assessment-bank-db.ts.)
 */
import { sectionForBankSubject, type DiscoveryCoverageBlueprint } from "./discovery-coverage-blueprint.js";

/**
 * The source language items are authored in, and so the language every
 * snapshot is served in today: the snapshot's `contentLanguage` is decided per
 * subject by the locale certification gate (`snapshotContentLanguage`,
 * K-T0), which serves the source language until a subject's placement items
 * are certified AND reviewed in the learner's language (K-T4).
 */
export const SERVED_CONTENT_LANGUAGE = "en";

/** The serving columns eligibility is judged on (NULL = not recorded). */
export interface EligibilityItem {
  subject: string;
  measure: string | null;
  contentLanguage: string | null;
}

function servesInSnapshotLanguage(it: { contentLanguage: string | null }): boolean {
  return it.contentLanguage === null || it.contentLanguage === SERVED_CONTENT_LANGUAGE;
}

/**
 * Whether an item may be served as a SCORED ACADEMIC item in a snapshot
 * (legacy selection scores every item it serves; the adult capability counts
 * what legacy selection could serve): its measure is the academic one and its
 * content is in the served language. NULL = not recorded = an item imported
 * before migration 0297 — eligible, so every existing bank (v1 / v2 and any
 * deployed one) selects byte-identically and in-flight snapshot hashes keep
 * verifying. Only an item whose recorded measure / language says otherwise —
 * a reviewed Speech or SEL task, content in another language — is excluded:
 * contract §1.2 forbids an academic Speech / SEL score.
 */
export function servesAsScoredAcademicItem(it: { measure: string | null; contentLanguage: string | null }): boolean {
  return (it.measure === null || it.measure === "academic_irt") && servesInSnapshotLanguage(it);
}

/**
 * `discovery-v1` eligibility: in the served language, and either academic
 * (NULL / academic_irt) or carrying exactly its blueprint section's measure
 * (an SEL task in the SEL section). A Speech task's section has no learner
 * tasks, so it is never selected either way. The bank inventory judges its
 * per-grade blueprint coverage over the same items.
 */
export function servesInDiscoverySection(it: EligibilityItem, bp: DiscoveryCoverageBlueprint): boolean {
  if (!servesInSnapshotLanguage(it)) return false;
  if (it.measure === null || it.measure === "academic_irt") return true;
  const key = sectionForBankSubject(it.subject);
  return key !== null && bp.sections.some((s) => s.key === key && s.measure === it.measure);
}

/**
 * Why a selection never puts an item of the SERVED version in a snapshot.
 * Closed set, most specific first:
 *   - `uncalibrated_no_irt`          the item carries no IRT parameters (a bank
 *                                    JSON only — the tables refuse it), so it
 *                                    can never be scored on the academic scale;
 *   - `wrong_language`               recorded in a language other than the
 *                                    served one;
 *   - `measure_mismatch`             a non-academic measure where the selection
 *                                    scores academically (legacy), or a measure
 *                                    that is not its blueprint section's;
 *   - `out_of_blueprint`             discovery-v1 only: the subject belongs to
 *                                    no blueprint section (science, social
 *                                    studies) — never administered, never counted;
 *   - `section_without_learner_tasks` discovery-v1 only: the section has no
 *                                    learner tasks in this blueprint (Speech).
 */
export const ITEM_EXCLUSION_REASONS = [
  "uncalibrated_no_irt",
  "wrong_language",
  "measure_mismatch",
  "out_of_blueprint",
  "section_without_learner_tasks",
] as const;
export type ItemExclusionReason = (typeof ITEM_EXCLUSION_REASONS)[number];

/** `hasIrt` false = the item has no IRT parameters (bank JSON only). */
export interface ExclusionItem extends EligibilityItem {
  hasIrt?: boolean;
}

/**
 * Why LEGACY selection leaves an item out; null = eligible. Null exactly when
 * `servesAsScoredAcademicItem` holds for an item that has IRT parameters.
 */
export function legacyItemExclusion(it: ExclusionItem): ItemExclusionReason | null {
  if (it.hasIrt === false) return "uncalibrated_no_irt";
  if (!servesInSnapshotLanguage(it)) return "wrong_language";
  if (!(it.measure === null || it.measure === "academic_irt")) return "measure_mismatch";
  return null;
}

/**
 * Why `discovery-v1` selection leaves an item out; null = eligible (in the
 * served language, its measure fits its section, and that section has learner
 * tasks). An academic-measure item never needs IRT-less handling here beyond
 * the same `uncalibrated_no_irt` rule: an SEL task without IRT is unscored by
 * design and stays eligible for its own section.
 */
export function discoveryItemExclusion(it: ExclusionItem, bp: DiscoveryCoverageBlueprint): ItemExclusionReason | null {
  if (!servesInSnapshotLanguage(it)) return "wrong_language";
  const key = sectionForBankSubject(it.subject);
  const section = key === null ? null : (bp.sections.find((s) => s.key === key) ?? null);
  const academic = it.measure === null || it.measure === "academic_irt";
  if (section === null) return academic ? "out_of_blueprint" : "measure_mismatch";
  if (!academic && section.measure !== it.measure) return "measure_mismatch";
  if (!section.learnerTasks) return "section_without_learner_tasks";
  if (it.hasIrt === false && section.measure === "academic_irt") return "uncalibrated_no_irt";
  return null;
}
