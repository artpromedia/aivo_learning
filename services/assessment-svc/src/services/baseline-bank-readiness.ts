/**
 * Bank-readiness validator — refuse to place a learner the bank cannot measure.
 *
 * WHY (P0 — AIVO-P0-06). The production bank
 * (packages/item-bank/data/assessment-bank-v1.json) holds TWELVE items covering
 * 12 of 78 K-12 subject x grade cells. Grades 7-12 contain zero items. The
 * selection layer never filtered by grade at all — it bucketed by SUBJECT only
 * and rotated through whatever existed — so a 9th grader's "adaptive placement"
 * was the same kindergarten counting item and 5th-grade fraction item every
 * other learner saw, scored as if it measured them.
 *
 * The only production guard tested bank EXISTENCE, not bank ADEQUACY:
 *
 *     if (!bank) { if (isProdLike()) throw ... }
 *
 * so a bank with one item per subject passed it. Every downstream safety valve
 * then degraded silently rather than failing: the engine's own floors
 * (SUBJECT_THETA_MIN_ITEMS = 4, SE_STOP = 0.5, MAX_ITEMS = 20) exceed what the
 * pool can supply, so the subject-coverage hold is released on pool exhaustion,
 * subject theta estimation drops under-evidenced subjects instead of erroring,
 * and the runner can return no next item with stop = false — leaving the
 * session row in_progress forever. Nothing in that chain told anyone the
 * placement was unmeasurable.
 *
 * This module makes adequacy an explicit, checkable precondition. It does NOT
 * invent items and it does NOT lower the bar; it reports honestly what the bank
 * can and cannot support so the caller can fail closed with a real reason.
 */
import type {
  CoverageReason,
  DiscoveryAreaKey,
  DiscoverySectionKey,
  ElaSubdomainKey,
} from "@aivo/aivo-intelligence-contracts";
import type { BankSnapshot, SnapshotItemRole } from "./baseline-bank.js";
import { GRADE_WINDOW, withinBaselineGradeWindow } from "./baseline-grade-window.js";
import {
  coverageBlueprintHash,
  sectionForBankSubject,
  type CoverageBlueprintSection,
  type CoverageMeasure,
  type DiscoveryCoverageBlueprint,
} from "./discovery-coverage-blueprint.js";

/** One item's coverage-relevant facts (a structural subset of LoadedItem). */
export interface CoverageItem {
  subject: string;
  gradeBand: string | null;
}

export interface BankCoverageReport {
  /** Can a defensible placement run be served for the requested grade band? */
  adequate: boolean;
  /** The grade band the report was computed for (null = unknown/ungraded). */
  gradeBand: string | null;
  /** Numeric grade parsed from gradeBand, or null when unparseable. */
  grade: number | null;
  /** Items whose grade falls inside the in-window band around the learner. */
  itemsInWindow: number;
  /** Distinct subjects represented among those in-window items. */
  subjectsInWindow: string[];
  /** Plain-language reasons the bank is inadequate (empty when adequate). */
  blockers: string[];
}

/**
 * Minimum items within the grade window needed for a defensible run.
 *
 * Matches the engine's own SUBJECT_THETA_MIN_ITEMS (4) per subject across the
 * MIN_SUBJECTS floor — below this the run cannot reach its stopping rule and
 * silently exhausts the pool instead.
 */
export const MIN_ITEMS_IN_WINDOW = 8;

/** Minimum distinct subjects needed for a MULTIDOMAIN placement. */
export const MIN_SUBJECTS_IN_WINDOW = 2;

/**
 * How far from the learner's enrolled grade an item may sit and still measure
 * them (±3; defined in baseline-grade-window.ts so the coverage blueprint can
 * commit to it without an import cycle, re-exported here for every existing
 * caller).
 */
export { GRADE_WINDOW, withinBaselineGradeWindow };

/**
 * Parse a grade band into a number. Accepts the shapes the platform stores:
 * "K", "0".."12", "Grade 3", "3rd", "grade-5". Returns null when unparseable
 * (an ungraded learner is not the same as a grade-0 learner).
 */
export function parseGrade(gradeBand: string | null | undefined): number | null {
  if (gradeBand === null || gradeBand === undefined) return null;
  const raw = String(gradeBand).trim().toLowerCase();
  if (raw === "") return null;
  if (raw === "k" || raw === "kindergarten" || raw.includes("kinder")) return 0;
  const m = raw.match(/(\d{1,2})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 && n <= 12 ? n : null;
}

/**
 * Assess whether `items` can support a placement run for `gradeBand`.
 *
 * An UNKNOWN learner grade is not treated as a failure: without a grade there
 * is no window to apply, so the whole bank is in scope and only the overall
 * volume/spread floors apply. Items with an unparseable grade are likewise
 * counted as in-window rather than discarded — this validator's job is to catch
 * a bank that cannot measure the learner, not to reject imperfect metadata.
 */
export function assessBankCoverage(
  items: readonly CoverageItem[],
  gradeBand: string | null,
): BankCoverageReport {
  const grade = parseGrade(gradeBand);

  const inWindow = items.filter((it) => {
    if (grade === null) return true; // no learner grade → no window to apply
    const g = parseGrade(it.gradeBand);
    if (g === null) return true; // ungraded item → usable at any grade
    // BX02 item 7: the window is env-resolved (delivery-policy/2 widens the
    // downward reach to K so a far-below-grade learner can be measured).
    return withinBaselineGradeWindow(g, grade);
  });

  const subjects = [...new Set(inWindow.map((it) => it.subject))].sort();
  const blockers: string[] = [];

  if (inWindow.length < MIN_ITEMS_IN_WINDOW) {
    blockers.push(
      `only ${inWindow.length} item(s) within ${GRADE_WINDOW} grade(s) of ` +
        `${gradeBand ?? "the learner's grade"}; ${MIN_ITEMS_IN_WINDOW} are required for a defensible placement`,
    );
  }
  if (subjects.length < MIN_SUBJECTS_IN_WINDOW) {
    blockers.push(
      `only ${subjects.length} subject(s) covered (${subjects.join(", ") || "none"}); ` +
        `${MIN_SUBJECTS_IN_WINDOW} are required for a multidomain placement`,
    );
  }

  return {
    adequate: blockers.length === 0,
    gradeBand,
    grade,
    itemsInWindow: inWindow.length,
    subjectsInWindow: subjects,
    blockers,
  };
}

/* ======================================================================== */
/* Blueprint-aware readiness (discovery-coverage/1, contract §6)            */
/* ======================================================================== */
//
// WHY (review B2). `assessBankCoverage` counts raw items and DISTINCT RAW
// SUBJECTS in the window, with no area identity: 7 math + 1 science passes
// with no reading at all, and 4 science + 4 social-studies items pass with no
// math and no reading. It also runs once, BEFORE selection, so nothing checks
// what the snapshot actually holds. The two functions below judge a bank (and
// a selected snapshot) against the four-area coverage blueprint instead:
// science / social studies are excluded by construction, math + reading
// floors (with a prerequisite ladder below the enrolled grade) gate start,
// and a missing writing / SEL / speech section is an explicit `unsupported`
// state — visible, never a blocker, never silently dropped.
//
// `assessBankCoverage` and its constants above stay exactly as they were for
// their existing callers (legacy selection, adult capability, validate-bank).

/** Per-section availability for one learner grade. */
export type SectionAvailability = "available" | "thin" | "unsupported";

/** Blueprint-relevant facts of a bank item (structural subset of a loaded bank item). */
export interface BlueprintCoverageItem extends CoverageItem {
  modalities?: readonly string[];
  lightReading?: boolean;
  irtB?: number;
  calibrationMethod?: string;
}

export interface PrerequisiteLadderReport {
  depth: number;
  /** Grades g-1 … max(0, g-depth), nearest first ("K", "1", …). */
  required: string[];
  available: string[];
  missing: string[];
}

export interface BlueprintSectionReport {
  section: DiscoverySectionKey;
  area: DiscoveryAreaKey;
  subdomain?: ElaSubdomainKey;
  measure: CoverageMeasure;
  learnerTasks: boolean;
  gatesStart: boolean;
  availability: SectionAvailability;
  /** Closed coverage reason when not `available`; null when available. */
  reason: CoverageReason | null;
  minItems: number;
  /** Section items in the whole bank (any grade). */
  totalItems: number;
  /** Section items within ± the blueprint `gradeWindow` of the learner (the legacy window rule). */
  inWindow: number;
  /** Graded section items below / above the window. */
  belowWindow: number;
  aboveWindow: number;
  /** Grades with ≥1 in-window section item, ascending. */
  gradesSpanned: string[];
  /** Academic sections with a known learner grade only. */
  ladder: PrerequisiteLadderReport | null;
  /** Authored b range over the in-window items. */
  bRange: { min: number; max: number } | null;
  /** In-window access paths (light reading; auditory delivery). */
  accessPaths: { lightReading: number; auditory: number };
  /** In-window items per calibration method. */
  calibration: Record<string, number>;
  /** Start blockers — only ever non-empty for a `gatesStart` section. */
  blockers: string[];
}

export interface BlueprintCoverageReport {
  blueprintVersion: string;
  blueprintHash: string;
  /** Math AND reading floors met, prerequisite ladders included. */
  adequate: boolean;
  gradeBand: string | null;
  grade: number | null;
  /** One per blueprint section, in blueprint order. */
  sections: BlueprintSectionReport[];
  /** Out-of-blueprint items (science, social studies, …): never administered, never counted. */
  excluded: { total: number; inWindow: number; bySubject: Record<string, number> };
  blockers: string[];
}

/** "K" for 0, else the grade number. */
export function gradeLabel(grade: number): string {
  return grade === 0 ? "K" : String(grade);
}

/** Grades g-1 … max(0, g-depth), nearest first. Empty for K or depth 0. */
export function prerequisiteLadderGrades(grade: number, depth: number): number[] {
  const out: number[] = [];
  for (let h = grade - 1; h >= Math.max(0, grade - depth); h -= 1) out.push(h);
  return out;
}

/**
 * The legacy window rule, per item (mirrors `assessBankCoverage`), with the
 * blueprint's own `gradeWindow` (the legacy GRADE_WINDOW in v1).
 */
export function inBlueprintWindow(
  learnerGrade: number | null,
  itemGradeBand: string | null | undefined,
  gradeWindow: number,
): boolean {
  if (learnerGrade === null) return true; // no learner grade → no window to apply
  const g = parseGrade(itemGradeBand);
  if (g === null) return true; // ungraded item → usable at any grade
  return Math.abs(g - learnerGrade) <= gradeWindow;
}

function unavailableReason(section: CoverageBlueprintSection): CoverageReason {
  if (section.measure === "communication_measure") return "no_reviewed_speech_tasks";
  if (section.measure === "sel_task") return "no_age_appropriate_sel_tasks";
  return "no_items_for_grade";
}

function ladderReport(
  section: CoverageBlueprintSection,
  learnerGrade: number | null,
  gradesPresent: ReadonlySet<number>,
): PrerequisiteLadderReport | null {
  if (section.measure !== "academic_irt" || learnerGrade === null || section.prerequisiteDepth <= 0) return null;
  const required = prerequisiteLadderGrades(learnerGrade, section.prerequisiteDepth);
  return {
    depth: section.prerequisiteDepth,
    required: required.map(gradeLabel),
    available: required.filter((h) => gradesPresent.has(h)).map(gradeLabel),
    missing: required.filter((h) => !gradesPresent.has(h)).map(gradeLabel),
  };
}

/**
 * Availability + start blockers, shared by the bank and snapshot checks.
 * `count` is the section's in-window (bank) or eligible (snapshot) items.
 */
function judgeSection(
  section: CoverageBlueprintSection,
  count: number,
  ladder: PrerequisiteLadderReport | null,
  where: string,
): { availability: SectionAvailability; reason: CoverageReason | null; blockers: string[] } {
  const blockers: string[] = [];
  if (!section.learnerTasks) {
    return { availability: "unsupported", reason: unavailableReason(section), blockers };
  }
  const missingLadder = ladder?.missing ?? [];
  if (section.gatesStart) {
    if (count < section.minItems) {
      blockers.push(
        `${section.key}: only ${count} item(s) ${where}; ${section.minItems} are required (SUBJECT_THETA_MIN_ITEMS)`,
      );
    }
    if (missingLadder.length > 0) {
      blockers.push(
        `${section.key}: no prerequisite probe at grade(s) ${missingLadder.join(", ")} ` +
          `(ladder depth ${ladder!.depth} below the enrolled grade)`,
      );
    }
  }
  if (count === 0) return { availability: "unsupported", reason: unavailableReason(section), blockers };
  if (count < section.minItems || missingLadder.length > 0) {
    return { availability: "thin", reason: unavailableReason(section), blockers };
  }
  return { availability: "available", reason: null, blockers };
}

function bumpCount(map: Record<string, number>, key: string): void {
  map[key] = (map[key] ?? 0) + 1;
}

/**
 * Judge a bank against the coverage blueprint for one learner grade (BEFORE
 * selection). Same window rule as `assessBankCoverage` (± the blueprint's
 * `gradeWindow` — the legacy GRADE_WINDOW in v1; unknown learner grade and
 * ungraded items stay in scope), but per blueprint
 * section: out-of-blueprint subjects are excluded and reported; math + reading
 * need `minItems` in-window items AND an item at every prerequisite-ladder
 * grade (g-1 … max(0, g-depth)) to be adequate; every other section's gap is
 * an explicit availability state, never a blocker.
 */
export function assessCoverageBlueprint(
  items: readonly BlueprintCoverageItem[],
  gradeBand: string | null,
  bp: DiscoveryCoverageBlueprint,
): BlueprintCoverageReport {
  const grade = parseGrade(gradeBand);
  const bySection = new Map<DiscoverySectionKey, BlueprintCoverageItem[]>();
  const excluded = { total: 0, inWindow: 0, bySubject: {} as Record<string, number> };
  for (const it of items) {
    const key = sectionForBankSubject(it.subject);
    if (key === null) {
      excluded.total += 1;
      if (inBlueprintWindow(grade, it.gradeBand, bp.gradeWindow)) excluded.inWindow += 1;
      bumpCount(excluded.bySubject, it.subject);
      continue;
    }
    const list = bySection.get(key) ?? [];
    list.push(it);
    bySection.set(key, list);
  }

  const sections: BlueprintSectionReport[] = bp.sections.map((section) => {
    const all = bySection.get(section.key) ?? [];
    const inWindow = all.filter((it) => inBlueprintWindow(grade, it.gradeBand, bp.gradeWindow));
    let belowWindow = 0;
    let aboveWindow = 0;
    const gradesPresent = new Set<number>();
    for (const it of all) {
      const g = parseGrade(it.gradeBand);
      if (g === null) continue;
      gradesPresent.add(g);
      if (grade !== null && g < grade - bp.gradeWindow) belowWindow += 1;
      if (grade !== null && g > grade + bp.gradeWindow) aboveWindow += 1;
    }
    const spanned = [
      ...new Set(inWindow.map((it) => parseGrade(it.gradeBand)).filter((g): g is number => g !== null)),
    ]
      .sort((a, b) => a - b)
      .map(gradeLabel);
    const bs = inWindow
      .map((it) => it.irtB)
      .filter((b): b is number => typeof b === "number" && Number.isFinite(b));
    const calibration: Record<string, number> = {};
    for (const it of inWindow) bumpCount(calibration, it.calibrationMethod ?? "unrecorded");
    const ladder = section.learnerTasks ? ladderReport(section, grade, gradesPresent) : null;
    const where = `within ${bp.gradeWindow} grade(s) of ${gradeBand ?? "the learner's grade"}`;
    const judged = judgeSection(section, inWindow.length, ladder, where);
    return {
      section: section.key,
      area: section.area,
      ...(section.subdomain ? { subdomain: section.subdomain } : {}),
      measure: section.measure,
      learnerTasks: section.learnerTasks,
      gatesStart: section.gatesStart,
      availability: judged.availability,
      reason: judged.reason,
      minItems: section.minItems,
      totalItems: all.length,
      inWindow: inWindow.length,
      belowWindow,
      aboveWindow,
      gradesSpanned: spanned,
      ladder,
      bRange: bs.length > 0 ? { min: Math.min(...bs), max: Math.max(...bs) } : null,
      accessPaths: {
        lightReading: inWindow.filter((it) => it.lightReading === true).length,
        auditory: inWindow.filter((it) => (it.modalities ?? []).includes("auditory")).length,
      },
      calibration,
      blockers: judged.blockers,
    };
  });

  const blockers = sections.flatMap((s) => s.blockers);
  return {
    blueprintVersion: bp.version,
    blueprintHash: coverageBlueprintHash(bp),
    adequate: blockers.length === 0,
    gradeBand,
    grade,
    sections,
    excluded,
    blockers,
  };
}

export interface SnapshotSectionReport {
  section: DiscoverySectionKey;
  area: DiscoveryAreaKey;
  subdomain?: ElaSubdomainKey;
  measure: CoverageMeasure;
  learnerTasks: boolean;
  gatesStart: boolean;
  availability: SectionAvailability;
  reason: CoverageReason | null;
  minItems: number;
  /** Engine-eligible (calibrated) section items in the snapshot. */
  items: number;
  /** Held-for-calibration items (excluded from the engine's bank). */
  uncalibrated: number;
  byRole: Record<SnapshotItemRole | "untagged", number>;
  /** Grades present among the eligible items (from `baseline.gradeBand`), ascending. */
  grades: string[];
  ladder: PrerequisiteLadderReport | null;
  blockers: string[];
}

export interface SnapshotCoverageReport {
  blueprintVersion: string;
  blueprintHash: string;
  adequate: boolean;
  bankId: string;
  bankVersion: string;
  itemPoolSnapshotHash: string;
  gradeBand: string | null;
  grade: number | null;
  sections: SnapshotSectionReport[];
  /** Out-of-blueprint items IN the snapshot — a Discovery selection must hold none. */
  outOfBlueprint: { total: number; bySubject: Record<string, number> };
  blockers: string[];
}

/**
 * The post-selection check: what the SELECTED snapshot can actually measure.
 * Counts only engine-eligible (calibrated) items per blueprint section and —
 * given the learner's grade — whether every prerequisite-ladder grade is
 * present (grades read from `baseline.gradeBand`, which the Discovery
 * selection carries; a snapshot without it cannot prove its ladder). Any
 * out-of-blueprint item, or a learner task in a section that has none in this
 * blueprint, is a blocker: the Discovery selection must never produce either.
 *
 * NOT an in-window floor: every eligible item counts toward `minItems`,
 * including prerequisite probes BELOW the grade window, so a snapshot of
 * three in-window items plus one below-window probe passes here. The
 * in-window floor is `assessCoverageBlueprint`, which the Discovery
 * selection runs BEFORE selecting; this check complements it and never
 * replaces it.
 *
 * `gradeBand` is REQUIRED (explicitly `null` for an unknown grade): the ladder
 * floor is judged only against a grade, so an optional argument would let a
 * caller drop the ladder check by leaving it out.
 */
export function assessSnapshotCoverage(
  snapshot: BankSnapshot,
  bp: DiscoveryCoverageBlueprint,
  opts: { gradeBand: string | null },
): SnapshotCoverageReport {
  if (opts === null || typeof opts !== "object" || opts.gradeBand === undefined) {
    throw new TypeError(
      "assessSnapshotCoverage: opts.gradeBand is required (pass null for an unknown grade) — the prerequisite-ladder floor is judged against it",
    );
  }
  const gradeBand = opts.gradeBand;
  const grade = parseGrade(gradeBand);
  const outOfBlueprint = { total: 0, bySubject: {} as Record<string, number> };
  const bySection = new Map<DiscoverySectionKey, BankSnapshot["items"]>();
  for (const it of snapshot.items) {
    const key = sectionForBankSubject(it.baseline.subjectId);
    if (key === null) {
      outOfBlueprint.total += 1;
      bumpCount(outOfBlueprint.bySubject, it.baseline.subjectId ?? "(none)");
      continue;
    }
    const list = bySection.get(key) ?? [];
    list.push(it);
    bySection.set(key, list);
  }

  const sections: SnapshotSectionReport[] = bp.sections.map((section) => {
    const all = bySection.get(section.key) ?? [];
    const eligible = all.filter((it) => it.uncalibrated !== true);
    const byRole: Record<SnapshotItemRole | "untagged", number> = {
      near: 0,
      prerequisite_probe: 0,
      sel_task: 0,
      untagged: 0,
    };
    for (const it of eligible) byRole[it.role ?? "untagged"] += 1;
    const gradesPresent = new Set(
      eligible.map((it) => parseGrade(it.baseline.gradeBand)).filter((g): g is number => g !== null),
    );
    const ladder = section.learnerTasks ? ladderReport(section, grade, gradesPresent) : null;
    const judged = judgeSection(section, eligible.length, ladder, "in the selected snapshot");
    const blockers = [...judged.blockers];
    if (!section.learnerTasks && all.length > 0) {
      blockers.push(
        `${section.key}: ${all.length} learner task(s) selected, but ${bp.version} has no learner tasks for this section`,
      );
    }
    return {
      section: section.key,
      area: section.area,
      ...(section.subdomain ? { subdomain: section.subdomain } : {}),
      measure: section.measure,
      learnerTasks: section.learnerTasks,
      gatesStart: section.gatesStart,
      availability: judged.availability,
      reason: judged.reason,
      minItems: section.minItems,
      items: eligible.length,
      uncalibrated: all.length - eligible.length,
      byRole,
      grades: [...gradesPresent].sort((a, b) => a - b).map(gradeLabel),
      ladder,
      blockers,
    };
  });

  const blockers = sections.flatMap((s) => s.blockers);
  if (outOfBlueprint.total > 0) {
    blockers.push(
      `${outOfBlueprint.total} out-of-blueprint item(s) selected ` +
        `(${Object.keys(outOfBlueprint.bySubject).sort().join(", ")}); a Discovery snapshot ` +
        `administers only ${bp.sections.map((s) => s.key).join(", ")}`,
    );
  }
  return {
    blueprintVersion: bp.version,
    blueprintHash: coverageBlueprintHash(bp),
    adequate: blockers.length === 0,
    bankId: snapshot.bankId,
    bankVersion: snapshot.bankVersion,
    itemPoolSnapshotHash: snapshot.itemPoolSnapshotHash,
    gradeBand,
    grade,
    sections,
    outOfBlueprint,
    blockers,
  };
}

/** One section's gap, as carried by a bank_insufficient refusal (additive). */
export interface BankInsufficientAreaReport {
  section: DiscoverySectionKey;
  area: DiscoveryAreaKey;
  subdomain?: ElaSubdomainKey;
  availability: SectionAvailability;
  reason: CoverageReason | null;
  blockers: string[];
}

/** `BankCoverageReport` plus the additive per-area view of a blueprint check. */
export interface BankInsufficientReport extends BankCoverageReport {
  /** Coverage blueprint the areas were judged against (absent on legacy-only reports). */
  blueprintVersion?: string;
  /** Per-section availability + blockers, in blueprint order (absent on legacy-only reports). */
  areas?: BankInsufficientAreaReport[];
}

/**
 * A blueprint report in the legacy `BankCoverageReport` shape, for refusal
 * paths that keep the existing envelope (`blockers`, counts).
 */
export function blueprintReportAsBankCoverage(
  report: BlueprintCoverageReport | SnapshotCoverageReport,
): BankCoverageReport {
  const counted = (s: BlueprintSectionReport | SnapshotSectionReport) => ("inWindow" in s ? s.inWindow : s.items);
  const withItems = report.sections.filter((s) => s.learnerTasks && counted(s) > 0);
  return {
    adequate: report.adequate,
    gradeBand: report.gradeBand,
    grade: report.grade,
    itemsInWindow: withItems.reduce((n, s) => n + counted(s), 0),
    subjectsInWindow: withItems.map((s) => s.section),
    blockers: [...report.blockers],
  };
}

/**
 * Thrown when the bank cannot support the requested cell. Carries the report so
 * the route can surface a specific, operator-actionable reason instead of a
 * generic 500 — and so the learner is told the baseline is unavailable rather
 * than being handed a mis-levelled one.
 *
 * Additive (discovery-coverage/1): given the blueprint report behind the
 * refusal, `report.areas` names each section's availability and blockers, so
 * an operator sees WHICH area the bank cannot measure, not only a count.
 */
export class BankInsufficientError extends Error {
  readonly code = "bank_insufficient";
  readonly report: BankInsufficientReport;

  constructor(report: BankCoverageReport, blueprint?: BlueprintCoverageReport | SnapshotCoverageReport) {
    super(
      `assessment-svc: the frozen assessment bank cannot support a baseline for ` +
        `grade band "${report.gradeBand ?? "unknown"}" — ${report.blockers.join("; ")}. ` +
        `Import a bank with adequate coverage (pnpm assessment:bank:import) before serving placements.`,
    );
    this.name = "BankInsufficientError";
    this.report = blueprint
      ? {
          ...report,
          blueprintVersion: blueprint.blueprintVersion,
          areas: blueprint.sections.map((s) => ({
            section: s.section,
            area: s.area,
            ...(s.subdomain ? { subdomain: s.subdomain } : {}),
            availability: s.availability,
            reason: s.reason,
            blockers: [...s.blockers],
          })),
        }
      : report;
  }
}
