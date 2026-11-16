/**
 * Baseline coverage by enrolled grade (onboarding decision 5,
 * docs/onboarding/dob-grade-design.md section 6).
 *
 * One question, answered from the readiness validator
 * (baseline-bank-readiness.ts) and nothing else: "can a NEW baseline start
 * for a learner enrolled in this grade, on this bank?" A grade the bank
 * cannot measure is a dead end today: POST /start refuses with
 * `bank_insufficient` in production/staging, so the lesson gate's
 * `baseline_required` state can never clear. learning-svc asks this question
 * (through the internal route in routes/baseline-coverage.ts) before it sends
 * a child to the baseline, and the offline coverage report
 * (scripts/baseline-coverage-report.ts) prints it for PreK, K and 1-12.
 *
 * It does NOT invent coverage and it does NOT lower a floor: every verdict
 * is `assessBankCoverage` (the legacy selection a new /start runs by default)
 * or `assessCoverageBlueprint` (the `discovery-v1` selection, when
 * AIVO_BASELINE_DISCOVERY_SECTIONS is on), over exactly the items that
 * selection may serve (`servesAsScoredAcademicItem` /
 * `servesInDiscoverySection`, the filters assessment-bank-db.ts applies).
 *
 * Pure: no DB, no IO. The bank is the caller's (a loaded frozen bank, or a
 * checked-in bank JSON mapped by `inventoryItemsFromBankJson`).
 */
import { SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import type { DiscoverySectionKey } from "@aivo/aivo-intelligence-contracts";
import { servesAsScoredAcademicItem, servesInDiscoverySection } from "./assessment-bank-db.js";
import {
  assessBankCoverage,
  assessCoverageBlueprint,
  assessLegacySelectionPool,
  parseGrade,
  type SectionAvailability,
} from "./baseline-bank-readiness.js";
import { isAdultGradeBand } from "./adult-capability.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1, type DiscoveryCoverageBlueprint } from "./discovery-coverage-blueprint.js";

export const BASELINE_COVERAGE_VERSION = "baseline-coverage/1";

/** The grades the report covers, in the spelling identity stores (packages/grade-placement). */
export const BASELINE_COVERAGE_GRADES = [
  { label: "PreK", stored: "PreK" },
  { label: "K", stored: "K" },
  ...Array.from({ length: 12 }, (_, i) => ({ label: String(i + 1), stored: `Grade ${i + 1}` })),
] as const;

/** The two selection algorithms a NEW /start can run (baseline-run.ts `BankParams.selectionVersion`). */
export type BaselineSelectionKind = "legacy" | "discovery-v1";

/**
 * The selection a NEW /start runs right now. The single source of truth for
 * the AIVO_BASELINE_DISCOVERY_SECTIONS rollout knob (baseline-run.ts reads it
 * through here), so the coverage answer and the start route never disagree.
 */
export function activeBaselineSelection(
  env: Record<string, string | undefined> = process.env,
): BaselineSelectionKind {
  const v = env.AIVO_BASELINE_DISCOVERY_SECTIONS;
  return v === "1" || v === "true" ? "discovery-v1" : "legacy";
}

/** A bank item's coverage-relevant columns (a LoadedItem or an InventoryItem both fit). */
export interface CoverageSourceItem {
  subject: string;
  gradeBand: string | null;
  modalities?: readonly string[];
  lightReading?: boolean;
  irtB?: number | null;
  calibrationMethod?: string;
  /** Migration 0297 columns; null/absent = not recorded (served as academic, "en"). */
  measure?: string | null;
  contentLanguage?: string | null;
}

export interface SubjectCoverage {
  subject: string;
  /** Items legacy selection may serve within the grade window. */
  itemsInWindow: number;
  /** Items tagged with exactly this grade. */
  itemsAtGrade: number;
  /** itemsInWindow >= SUBJECT_THETA_MIN_ITEMS: the engine can estimate a θ for the subject. */
  measurable: boolean;
}

export interface SectionCoverage {
  section: DiscoverySectionKey;
  availability: SectionAvailability;
  inWindow: number;
  gatesStart: boolean;
}

export interface GradeBaselineCoverage {
  /** The grade as asked ("PreK", "K", "Grade 7", "7", …). */
  grade: string;
  /** What the validator made of it; null = read as an UNKNOWN grade (no window applies). */
  parsedGrade: number | null;
  /** The selection a new /start would run. */
  selection: BaselineSelectionKind;
  /** Can a new baseline start for this grade under `selection`? */
  measurable: boolean;
  legacy: { adequate: boolean; itemsInWindow: number; subjectsInWindow: string[]; blockers: string[] };
  discovery: { adequate: boolean; blockers: string[]; sections: SectionCoverage[] };
  /** Per raw bank subject, under legacy selection (the default run). */
  subjects: SubjectCoverage[];
  /** Plain-language caveats the verdict alone hides (never a verdict change). */
  notes: string[];
}

function legacyServable<T extends CoverageSourceItem>(items: readonly T[]): T[] {
  return items.filter((it) =>
    servesAsScoredAcademicItem({ measure: it.measure ?? null, contentLanguage: it.contentLanguage ?? null }),
  );
}

function discoveryServable<T extends CoverageSourceItem>(items: readonly T[], bp: DiscoveryCoverageBlueprint): T[] {
  return items.filter((it) =>
    servesInDiscoverySection(
      { subject: it.subject, measure: it.measure ?? null, contentLanguage: it.contentLanguage ?? null },
      bp,
    ),
  );
}

/**
 * The coverage verdict for one grade. Both selections are computed so a
 * report shows both; `measurable` is the one a new /start would enforce.
 */
export function baselineCoverageForGrade(
  items: readonly CoverageSourceItem[],
  grade: string,
  opts: { selection?: BaselineSelectionKind; blueprint?: DiscoveryCoverageBlueprint } = {},
): GradeBaselineCoverage {
  const selection = opts.selection ?? activeBaselineSelection();
  const bp = opts.blueprint ?? DISCOVERY_COVERAGE_BLUEPRINT_V1;
  const parsedGrade = parseGrade(grade);

  const legacyItems = legacyServable(items);
  // What a legacy /start enforces: the gate (env-resolved window) AND the pool
  // the selection actually draws from (fixed window). Identical under the
  // default window; under a widened gate the pool is the stricter one (K12-7).
  const gate = assessBankCoverage(legacyItems, grade);
  const pool = assessLegacySelectionPool(legacyItems, grade);
  const legacy = {
    ...gate,
    adequate: gate.adequate && pool.adequate,
    blockers: [...new Set([...gate.blockers, ...pool.blockers])],
  };

  const discoveryItems = discoveryServable(items, bp).map((it) => ({
    subject: it.subject,
    gradeBand: it.gradeBand,
    modalities: it.modalities,
    lightReading: it.lightReading,
    irtB: typeof it.irtB === "number" ? it.irtB : undefined,
    calibrationMethod: it.calibrationMethod,
  }));
  const discovery = assessCoverageBlueprint(discoveryItems, grade, bp);

  // Per subject: the SAME window rule (assessBankCoverage over that
  // subject's items), so a subject count can never disagree with the verdict.
  const bySubject = new Map<string, CoverageSourceItem[]>();
  for (const it of legacyItems) {
    const list = bySubject.get(it.subject) ?? [];
    list.push(it);
    bySubject.set(it.subject, list);
  }
  const subjects: SubjectCoverage[] = [...bySubject.keys()].sort().map((subject) => {
    const list = bySubject.get(subject)!;
    const itemsInWindow = assessBankCoverage(list, grade).itemsInWindow;
    const itemsAtGrade =
      parsedGrade === null ? 0 : list.filter((it) => parseGrade(it.gradeBand) === parsedGrade).length;
    return { subject, itemsInWindow, itemsAtGrade, measurable: itemsInWindow >= SUBJECT_THETA_MIN_ITEMS };
  });

  const notes: string[] = [];
  if (parsedGrade === null) {
    notes.push(
      `the validator reads "${grade}" as an unknown grade (parseGrade returns null), so no grade window ` +
        `applies and every item in the bank counts as in window`,
    );
    const lowest = Math.min(
      ...legacyItems.map((it) => parseGrade(it.gradeBand)).filter((g): g is number => g !== null),
    );
    if (Number.isFinite(lowest)) {
      notes.push(`the bank holds no item tagged "${grade}"; its lowest tagged grade is ${lowest === 0 ? "K" : lowest}`);
    }
  }

  return {
    grade,
    parsedGrade,
    selection,
    measurable: selection === "discovery-v1" ? discovery.adequate : legacy.adequate,
    legacy: {
      adequate: legacy.adequate,
      itemsInWindow: legacy.itemsInWindow,
      subjectsInWindow: legacy.subjectsInWindow,
      blockers: legacy.blockers,
    },
    discovery: {
      adequate: discovery.adequate,
      blockers: discovery.blockers,
      sections: discovery.sections.map((s) => ({
        section: s.section,
        availability: s.availability,
        inWindow: s.inWindow,
        gatesStart: s.gatesStart,
      })),
    },
    subjects,
    notes,
  };
}

/* ------------------------------------------------------------------------ */
/* The answer the internal route gives learning-svc                         */
/* ------------------------------------------------------------------------ */

export type BaselineCoverageReason =
  /** The bank can measure the grade: the baseline is the way in. */
  | "measurable"
  /** The bank cannot measure the grade: /start refuses (bank_insufficient). */
  | "bank_cannot_measure_grade"
  /** No servable frozen bank in production/staging: /start refuses every grade. */
  | "no_servable_bank"
  /** No frozen bank outside production/staging: /start serves the dev seed, so no verdict. */
  | "dev_seed_fallback"
  /** An adult band is judged by the adult capability report, not this one. */
  | "adult_grade_band"
  /** The learner has no grade to judge. */
  | "grade_missing";

export interface BaselineCoverageAnswer {
  version: typeof BASELINE_COVERAGE_VERSION;
  grade: string | null;
  parsedGrade: number | null;
  /**
   * true  = a baseline can start for this grade (keep asking for it);
   * false = it cannot (the bank's own verdict): defer placement;
   * null  = no verdict this service can stand behind (callers keep the gate).
   */
  measurable: boolean | null;
  reason: BaselineCoverageReason;
  selection: BaselineSelectionKind;
  bank: { bankId: string; version: string } | null;
  blockers: string[];
}

/**
 * The internal answer for one grade, given the bank /start would serve
 * (`bank` null = none loaded). `prodLike` decides what "no bank" means,
 * mirroring buildBaselineSnapshotFromDb: production/staging refuse, dev/test
 * serve the seed double.
 */
export function baselineCoverageAnswer(input: {
  grade: string | null;
  bank: { bankId: string; version: string; items: readonly CoverageSourceItem[] } | null;
  prodLike: boolean;
  selection?: BaselineSelectionKind;
}): BaselineCoverageAnswer {
  const selection = input.selection ?? activeBaselineSelection();
  const grade = typeof input.grade === "string" && input.grade.trim() ? input.grade.trim() : null;
  const base = {
    version: BASELINE_COVERAGE_VERSION,
    grade,
    parsedGrade: parseGrade(grade),
    selection,
    bank: input.bank ? { bankId: input.bank.bankId, version: input.bank.version } : null,
  } as const;
  if (grade === null) return { ...base, measurable: null, reason: "grade_missing", blockers: [] };
  if (isAdultGradeBand(grade)) return { ...base, measurable: null, reason: "adult_grade_band", blockers: [] };
  if (!input.bank) {
    return input.prodLike
      ? { ...base, measurable: false, reason: "no_servable_bank", blockers: ["no frozen, review-approved bank is servable"] }
      : { ...base, measurable: null, reason: "dev_seed_fallback", blockers: [] };
  }
  const coverage = baselineCoverageForGrade(input.bank.items, grade, { selection });
  return {
    ...base,
    measurable: coverage.measurable,
    reason: coverage.measurable ? "measurable" : "bank_cannot_measure_grade",
    blockers: selection === "discovery-v1" ? coverage.discovery.blockers : coverage.legacy.blockers,
  };
}
