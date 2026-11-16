/**
 * The REACH of one frozen bank version: every scope a NEW baseline could
 * validly be served from that version alone (K12-7 placement trust).
 *
 * WHY. The default serving version used to be simply the semver-highest
 * approved frozen row. A bank version is a WHOLE bank — nothing in
 * `assessment_bank_versions` declares a version to be a partial overlay — so a
 * newer version that held a qualified pool for one subject only silently
 * replaced every other subject's pool: legacy selection lost the other
 * subjects (or, with fewer than two subjects left, every /start answered
 * `bank_insufficient`), and discovery-v1 lost its reading floor. Reach is what
 * the selection rule (`selectServingBankVersion`) compares so that a newer
 * version becomes the default only when it gives up nothing the serving
 * default validly measures.
 *
 * A scope is a string key, valid or absent — never a count:
 *
 *   legacy/start@G                 the legacy adequacy checks /start enforces
 *                                  pass for grade G (`assessBankCoverage`, with
 *                                  the grade window the process resolves, and
 *                                  `assessLegacySelectionPool`, the pool the
 *                                  selection actually draws from);
 *   legacy/pool/<subject>@G        an academic subject holds at least
 *                                  SUBJECT_THETA_MIN_ITEMS servable items inside
 *                                  the selection's fixed ±GRADE_WINDOW of G —
 *                                  enough for the engine to estimate a θ;
 *   discovery-v1/start@G           the coverage blueprint's start floors pass;
 *   discovery-v1/section/<key>@G   a blueprint section with learner tasks is
 *                                  `available` (its floor and, for an academic
 *                                  section, its whole prerequisite ladder).
 *
 * G is `unknown` (a learner with no grade: no window applies) or K, 1 … 12.
 * Both selections are always judged: the selection a NEW /start runs is a
 * runtime knob (AIVO_BASELINE_DISCOVERY_SECTIONS), so a version must keep the
 * reach of both. A thin pool (below its floor) is NOT a scope — reach protects
 * pools that can yield a measurement, never a remainder that could not.
 *
 * Every verdict is the readiness validator's own (`assessBankCoverage`,
 * `assessCoverageBlueprint`) over exactly the items each selection may serve
 * (bank-item-eligibility.ts). Pure apart from the grade window
 * `assessBankCoverage` resolves from the environment.
 */
import { SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import { canonicalSubjectKey } from "@aivo/scoring";
import { servesAsScoredAcademicItem, servesInDiscoverySection } from "./bank-item-eligibility.js";
import {
  assessBankCoverage,
  assessCoverageBlueprint,
  assessLegacySelectionPool,
  gradeLabel,
  parseGrade,
} from "./baseline-bank-readiness.js";
import { GRADE_WINDOW } from "./baseline-grade-window.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1, type DiscoveryCoverageBlueprint } from "./discovery-coverage-blueprint.js";

export const BANK_REACH_VERSION = "bank-reach/1";

/** The grade keys reach is judged at: a learner with no grade, then K-12. */
export const REACH_UNKNOWN_GRADE = "unknown";
export const REACH_GRADES: readonly string[] = [
  REACH_UNKNOWN_GRADE,
  ...Array.from({ length: 13 }, (_, g) => gradeLabel(g)),
];

/** One bank item's reach-relevant columns (a loaded item, a DB row or a bank-JSON item all fit). */
export interface ReachItem {
  subject: string;
  gradeBand: string | null;
  measure: string | null;
  contentLanguage: string | null;
}

/** Canonical keys of the subjects that never carry an academic θ (SEL, Speech). */
const NON_ACADEMIC_SUBJECT_KEYS: ReadonlySet<string> = new Set(["social", "speech"]);

/**
 * The canonical subject a legacy pool is counted under (the engine estimates a
 * θ per canonical subject, whatever the bank spells it); null for SEL / Speech,
 * which never yield an academic placement. A spelling that does not
 * canonicalize keeps its own (lower-cased) name — it is still a pool the
 * legacy snapshot would hold.
 */
function legacyPoolSubject(rawSubject: string): string | null {
  const key = canonicalSubjectKey(rawSubject);
  if (key === null) return rawSubject.trim().toLowerCase() || null;
  return NON_ACADEMIC_SUBJECT_KEYS.has(key) ? null : key;
}

/**
 * Every scope `items` validly serves, sorted. `items` must be ALL the items of
 * one frozen bank version.
 */
export function bankVersionReach(
  items: readonly ReachItem[],
  bp: DiscoveryCoverageBlueprint = DISCOVERY_COVERAGE_BLUEPRINT_V1,
): string[] {
  const legacyItems = items.filter(servesAsScoredAcademicItem);
  const discoveryItems = items.filter((it) => servesInDiscoverySection(it, bp));
  const scopes = new Set<string>();

  for (const label of REACH_GRADES) {
    const gradeBand = label === REACH_UNKNOWN_GRADE ? null : label;
    const grade = parseGrade(gradeBand);

    // A legacy start needs the gate AND the pool the selection draws from.
    if (assessBankCoverage(legacyItems, gradeBand).adequate && assessLegacySelectionPool(legacyItems, gradeBand).adequate) {
      scopes.add(`legacy/start@${label}`);
    }
    const poolCounts = new Map<string, number>();
    for (const it of legacyItems) {
      const subject = legacyPoolSubject(it.subject);
      if (subject === null) continue;
      // The legacy selection's own window: fixed ±GRADE_WINDOW, an unknown
      // learner grade or an ungraded item in scope (assessment-bank-db.ts).
      const g = parseGrade(it.gradeBand);
      if (grade !== null && g !== null && Math.abs(g - grade) > GRADE_WINDOW) continue;
      poolCounts.set(subject, (poolCounts.get(subject) ?? 0) + 1);
    }
    for (const [subject, n] of poolCounts) {
      if (n >= SUBJECT_THETA_MIN_ITEMS) scopes.add(`legacy/pool/${subject}@${label}`);
    }

    const blueprint = assessCoverageBlueprint(discoveryItems, gradeBand, bp);
    if (blueprint.adequate) scopes.add(`discovery-v1/start@${label}`);
    for (const section of blueprint.sections) {
      if (section.learnerTasks && section.availability === "available") {
        scopes.add(`discovery-v1/section/${section.section}@${label}`);
      }
    }
  }
  return [...scopes].sort();
}

/** The scopes `serving` holds that `candidate` does not, sorted. Empty = the candidate gives up nothing. */
export function lostReach(serving: Iterable<string>, candidate: Iterable<string>): string[] {
  const kept = new Set(candidate);
  return [...new Set(serving)].filter((scope) => !kept.has(scope)).sort();
}

/** ["K","1","2","5"] → "K-2, 5"; `unknown` is listed last, by name. */
function compressGradeLabels(labels: readonly string[]): string {
  const nums = [...new Set(labels.map((l) => parseGrade(l)).filter((g): g is number => g !== null))].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    runs.push(i === j ? gradeLabel(nums[i]) : `${gradeLabel(nums[i])}-${gradeLabel(nums[j])}`);
    i = j;
  }
  if (labels.includes(REACH_UNKNOWN_GRADE)) runs.push("no grade");
  return runs.join(", ");
}

/**
 * Lost scopes grouped for a log line / the inventory:
 * `legacy/pool/reading at grade(s) K-12, no grade`. One entry per scope kind,
 * in scope order.
 */
export function summarizeReach(scopes: readonly string[]): string[] {
  const byKind = new Map<string, string[]>();
  for (const scope of scopes) {
    const at = scope.lastIndexOf("@");
    const kind = at < 0 ? scope : scope.slice(0, at);
    const grade = at < 0 ? REACH_UNKNOWN_GRADE : scope.slice(at + 1);
    const list = byKind.get(kind) ?? [];
    list.push(grade);
    byKind.set(kind, list);
  }
  return [...byKind.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([kind, grades]) => `${kind} at grade(s) ${compressGradeLabels(grades)}`);
}
