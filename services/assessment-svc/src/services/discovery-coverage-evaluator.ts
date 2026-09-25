/**
 * Discovery coverage evaluator (implementation contract §4 + §6) — the ONE
 * place a bundle's per-area coverage is decided.
 *
 * Two layers, one evaluator:
 *   - the WORKFLOW layer (not_started / assessing / inaccessible / unsupported
 *     / deferred) comes from the section's own state, the selected snapshot's
 *     availability and the bundle's barriers;
 *   - for a CLOSED academic section, the coverage state IS its evidence-
 *     sufficiency level (`not_assessed` → `insufficient` once closed), so a
 *     `placement_stable` stop at SE 0.8 is `provisional` here and on the
 *     placement — never "sufficient" in one place and "provisional" in the
 *     other. The sufficiency rule itself lives in @aivo/scoring
 *     (`assessEvidenceSufficiency`, evidence-sufficiency/1); it is INJECTED
 *     (`assessSufficiency`) so this module never restates it and the bundle
 *     wiring passes the real one. The seam speaks the contracts' shapes
 *     (`SubjectMeasurement` field names in, `SubjectMeasurementSufficiency`
 *     out), so that function plugs in without an adapter. A closed section
 *     with no measurement is never given an invented one, and one the
 *     selected snapshot holds no item for stays `unsupported` (as while
 *     pending) rather than becoming an "insufficient" learner result.
 *   - SEL and Speech follow their own evidence rules (§6): SEL learner tasks
 *     are never scored and alone are at most `provisional`; Speech has no
 *     learner tasks in discovery-coverage/1 and is `unsupported` unless
 *     governed external evidence stands for it.
 *
 * Independent ≠ supported (§1.5): a skipped, access-barrier or supported
 * serving is never an independent item. The evaluator counts independence
 * itself from the served records — a caller cannot hand it an inflated count —
 * and passes that count to the sufficiency rule.
 *
 * Pure and deterministic: no DB, no clock (`evaluatedAt` is an input), no IO.
 * Output is the contracts `DiscoveryBundleCoverage`: exactly four areas in
 * `DISCOVERY_AREA_KEYS` order, ELA always carrying [reading, writing] and
 * rolled up with the contracts' `rollUpElaCoverage` (never an average).
 */
import type { StopDecision } from "@aivo/adaptive-baseline";
import {
  DISCOVERY_SECTION_KEYS,
  rollUpElaCoverage,
  type AccessBarrierKind,
  type CoverageReason,
  type CoverageState,
  type DiscoveryAreaCoverage,
  type DiscoveryBundleCoverage,
  type DiscoveryBundleStatus,
  type DiscoverySectionKey,
  type DiscoverySubdomainCoverage,
  type SubjectMeasurement,
  type SubjectMeasurementSufficiency,
} from "@aivo/aivo-intelligence-contracts";
import type { SnapshotCoverageReport } from "./baseline-bank-readiness.js";
import {
  blueprintSection,
  coverageBlueprintHash,
  type CoverageBlueprintSection,
  type DiscoveryCoverageBlueprint,
} from "./discovery-coverage-blueprint.js";

/* -------------------------------- Inputs -------------------------------- */

/** A section's workflow state inside the bundle. */
export const DISCOVERY_SECTION_STATUSES = ["pending", "active", "paused", "closed", "deferred"] as const;
export type DiscoverySectionStatus = (typeof DISCOVERY_SECTION_STATUSES)[number];

/**
 * Why a section closed: the engine's stopping reason for that section's run,
 * or `finalized_early` when the bundle was finalized while it was still open.
 */
export type DiscoverySectionCloseReason =
  | Extract<
      StopDecision["reason"],
      "max_items" | "bank_exhausted" | "skip_streak" | "se_below_threshold" | "placement_stable"
    >
  | "finalized_early";

/** One serving of a section (a structural subset of the engine's `ItemResponse`). */
export interface DiscoverySectionServing {
  skipped?: boolean;
  accessBarrier?: boolean;
  /** Answered with support (hint / model / worked example) — a separate evidence channel. */
  supported?: boolean;
}

/**
 * The measured subject behind an academic section: the estimate facts of the
 * contracts' `SubjectMeasurement` record (field names and all), so the bundle
 * wiring passes the persisted record as-is. Its `independentCount` is NOT read
 * — the evaluator counts independence itself from the servings.
 */
export type AcademicSectionMeasurement = Pick<
  SubjectMeasurement,
  "basis" | "standardError" | "converged" | "floorBound" | "ceilingBound" | "distinctSkills"
>;

export interface DiscoverySectionEvidence {
  key: DiscoverySectionKey;
  status: DiscoverySectionStatus;
  /** Required when `status === "closed"`. */
  closedReason?: DiscoverySectionCloseReason;
  /** Every serving of the section, in order (skips and barriers included). */
  servings: readonly DiscoverySectionServing[];
  /** Academic sections: the section's subject measurement; absent = nothing measured. */
  measurement?: AcademicSectionMeasurement;
}

/**
 * What the injected sufficiency rule reads: the same `SubjectMeasurement`
 * fields @aivo/scoring's `SufficiencyEvidence` picks, with `independentCount`
 * set to the evaluator's own count.
 */
export type EvidenceSufficiencyInput = AcademicSectionMeasurement & Pick<SubjectMeasurement, "independentCount">;
/**
 * @aivo/scoring `assessEvidenceSufficiency` (evidence-sufficiency/1), injected
 * by the bundle wiring; it returns the contracts' `SubjectMeasurementSufficiency`.
 */
export type AssessEvidenceSufficiency = (input: EvidenceSufficiencyInput) => SubjectMeasurementSufficiency;

/** An access-barrier event recorded against a section (access_barrier_events). */
export interface DiscoveryBarrierRecord {
  section: DiscoverySectionKey;
  barrierKind: AccessBarrierKind;
}

/** Governed external Speech evidence (therapist / SLP assessment via the requirement set). */
export type ExternalSpeechEvidence =
  | { area: "speech"; status: "governed"; sufficiency: "sufficient" | "provisional" }
  | { area: "speech"; status: "pending_requirement" };

/** An adult SEL observation; only `governed: true` observations count. */
export interface AdultSelObservation {
  area: "sel";
  role: "caregiver" | "teacher" | "therapist";
  governed: boolean;
  observedAt: string;
}

export interface EvaluateDiscoveryCoverageInput {
  bp: DiscoveryCoverageBlueprint;
  bundle: {
    bundleId: string;
    breaksTaken: number;
    /** The learner (or adult) paused the bundle ("break" / "finish later"). */
    paused: boolean;
    pausedAfterSection?: number;
    /** RFC3339 evaluation time (injected — the evaluator reads no clock). */
    evaluatedAt: string;
  };
  /** `assessSnapshotCoverage` over the bundle's pinned snapshot, against `bp`. */
  snapshotReport: SnapshotCoverageReport;
  /** Section state; a section with no entry is `pending`. */
  sections: readonly DiscoverySectionEvidence[];
  barriers: readonly DiscoveryBarrierRecord[];
  externalEvidence: readonly ExternalSpeechEvidence[];
  adultObservations: readonly AdultSelObservation[];
  /** The bundle was finalized; unfinished sections close as `finalized_early`. */
  finalized: boolean;
  assessSufficiency: AssessEvidenceSufficiency;
}

/* ------------------------------- Evaluation ------------------------------ */

interface SectionCoverage {
  state: CoverageState;
  reason: CoverageReason;
  itemsIndependent: number;
  itemsNeeded: number;
}

const CLOSE_REASON_CODE: Readonly<Record<DiscoverySectionCloseReason, CoverageReason>> = {
  se_below_threshold: "stopped_precise",
  placement_stable: "stopped_stable",
  max_items: "stopped_item_cap",
  bank_exhausted: "bank_exhausted",
  skip_streak: "skip_streak",
  finalized_early: "finalized_early",
};

/** Skips, barriers and supported answers are never independent evidence. */
function independentCount(servings: readonly DiscoverySectionServing[]): number {
  return servings.filter((s) => !s.skipped && !s.accessBarrier && !s.supported).length;
}

function hadBarrier(ev: DiscoverySectionEvidence, barriers: readonly DiscoveryBarrierRecord[]): boolean {
  return ev.servings.some((s) => s.accessBarrier === true) || barriers.some((b) => b.section === ev.key);
}

/** Finalizing an unfinished bundle closes its open sections as `finalized_early`. */
function effectiveStatus(
  ev: DiscoverySectionEvidence,
  finalized: boolean,
): { status: DiscoverySectionStatus; closedReason?: DiscoverySectionCloseReason } {
  if (finalized && (ev.status === "active" || ev.status === "paused")) {
    return { status: "closed", closedReason: "finalized_early" };
  }
  if (ev.status === "closed" && !ev.closedReason) {
    throw new Error(`discovery coverage: section ${ev.key} is closed without a closedReason`);
  }
  return { status: ev.status, closedReason: ev.closedReason };
}

/** Workflow states shared by the learner-task sections before any evidence rule applies. */
function openSectionState(
  status: DiscoverySectionStatus,
  independent: number,
  section: CoverageBlueprintSection,
): { state: CoverageState; reason: CoverageReason } | null {
  if (status === "active") return { state: "assessing", reason: "section_active" };
  if (status === "paused") {
    return independent < section.minItems
      ? { state: "assessing", reason: "paused_below_minimum" }
      : { state: "assessing", reason: "section_active" };
  }
  return null;
}

function evaluateAcademic(
  section: CoverageBlueprintSection,
  ev: DiscoverySectionEvidence,
  snap: SnapshotCoverageReport["sections"][number],
  input: EvaluateDiscoveryCoverageInput,
): SectionCoverage {
  const itemsIndependent = independentCount(ev.servings);
  const out = (state: CoverageState, reason: CoverageReason): SectionCoverage => ({
    state,
    reason,
    itemsIndependent,
    itemsNeeded: section.minItems,
  });
  const { status, closedReason } = effectiveStatus(ev, input.finalized);
  if (status === "deferred") return out("deferred", "deferred_by_adult");
  if (status === "pending") {
    if (snap.availability === "unsupported") return out("unsupported", snap.reason ?? "no_items_for_grade");
    return out("not_started", input.finalized ? "finalized_early" : "section_pending");
  }
  const open = openSectionState(status, itemsIndependent, section);
  if (open) return out(open.state, open.reason);

  // Closed. A section the selected snapshot holds no item for, closed (or
  // finalized) with no independent answer, is `unsupported` exactly as it is
  // while pending — never an "insufficient" learner result for items that did
  // not exist (§1.6, §6; the same rule as SEL). With nothing to administer, a
  // barrier recorded against it is not why no evidence exists.
  if (itemsIndependent === 0 && snap.availability === "unsupported") {
    return out("unsupported", snap.reason ?? "no_items_for_grade");
  }
  // A section that could not gather its minimum because access broke
  // down is INACCESSIBLE — a barrier is never low ability.
  if (itemsIndependent < section.minItems && hadBarrier(ev, input.barriers)) {
    return out("inaccessible", "access_barrier");
  }
  const m = ev.measurement;
  if (!m) {
    // Nothing measured is never dressed up as a measurement. With no
    // independent answer this is the contract's not_assessed → insufficient
    // (§4). With independent answers the kernel always records one (basis
    // "insufficient" below SUBJECT_THETA_MIN_ITEMS), so a missing record is a
    // wiring defect — refused rather than guessed.
    if (itemsIndependent > 0) {
      throw new Error(
        `discovery coverage: closed section ${ev.key} has ${itemsIndependent} independent answer(s) but no measurement`,
      );
    }
    return out("insufficient", CLOSE_REASON_CODE[closedReason!]);
  }
  const sufficiency = input.assessSufficiency({
    basis: m.basis,
    standardError: m.standardError,
    converged: m.converged,
    floorBound: m.floorBound,
    ceilingBound: m.ceilingBound,
    distinctSkills: m.distinctSkills,
    independentCount: itemsIndependent,
  });
  const state: CoverageState = sufficiency.level === "not_assessed" ? "insufficient" : sufficiency.level;
  if (state === "provisional" && m.floorBound) return out(state, "floor_bound");
  if (state === "provisional" && m.ceilingBound) return out(state, "ceiling_bound");
  return out(state, CLOSE_REASON_CODE[closedReason!]);
}

function evaluateSel(
  section: CoverageBlueprintSection,
  ev: DiscoverySectionEvidence,
  snap: SnapshotCoverageReport["sections"][number],
  input: EvaluateDiscoveryCoverageInput,
): SectionCoverage {
  // SEL learner responses are evidence, never scored: a "task" is any
  // independent (non-skipped, non-barrier, unsupported) response.
  const tasks = independentCount(ev.servings);
  const adult = input.adultObservations.filter((o) => o.area === "sel" && o.governed === true).length;
  const out = (state: CoverageState, reason: CoverageReason): SectionCoverage => ({
    state,
    reason,
    itemsIndependent: tasks,
    itemsNeeded: section.minItems,
  });
  const { status, closedReason } = effectiveStatus(ev, input.finalized);
  const open = openSectionState(status, tasks, section);
  if (open) return out(open.state, open.reason);
  if (status === "pending" || status === "deferred") {
    if (adult > 0) return out("provisional", "adult_observation_only");
    if (status === "deferred") return out("deferred", "deferred_by_adult");
    if (snap.availability === "unsupported") return out("unsupported", "no_age_appropriate_sel_tasks");
    return out("not_started", input.finalized ? "finalized_early" : "section_pending");
  }
  // Closed.
  if (tasks >= section.minItems) {
    return adult > 0
      ? out("sufficient", "learner_and_adult_evidence")
      : out("provisional", "learner_tasks_only");
  }
  if (adult > 0) {
    return tasks > 0 ? out("provisional", "learner_and_adult_evidence") : out("provisional", "adult_observation_only");
  }
  // §6: no in-window SEL item and no observation is `unsupported` whether the
  // section is still pending or was closed empty — never an "insufficient"
  // learner result for tasks that did not exist.
  if (tasks === 0 && snap.availability === "unsupported") return out("unsupported", "no_age_appropriate_sel_tasks");
  if (hadBarrier(ev, input.barriers)) return out("inaccessible", "access_barrier");
  return out("insufficient", CLOSE_REASON_CODE[closedReason!]);
}

function evaluateSpeech(
  section: CoverageBlueprintSection,
  ev: DiscoverySectionEvidence,
  input: EvaluateDiscoveryCoverageInput,
): SectionCoverage {
  if (section.learnerTasks || ev.servings.length > 0) {
    // discovery-coverage/1 has no Speech learner task (no reviewed Speech
    // content exists); a serving here means reading items were administered
    // as "speech" — refuse rather than count them.
    throw new Error(
      `discovery coverage: ${input.bp.version} evaluates Speech from governed external evidence only; ` +
        `got ${ev.servings.length} learner serving(s)`,
    );
  }
  const out = (state: CoverageState, reason: CoverageReason): SectionCoverage => ({
    state,
    reason,
    itemsIndependent: 0,
    itemsNeeded: section.minItems,
  });
  const governed = input.externalEvidence.filter(
    (e): e is Extract<ExternalSpeechEvidence, { status: "governed" }> =>
      e.area === "speech" && e.status === "governed",
  );
  if (governed.some((e) => e.sufficiency === "sufficient")) return out("sufficient", "external_evidence_governed");
  if (governed.length > 0) return out("provisional", "external_evidence_governed");
  if (ev.status === "deferred") return out("deferred", "deferred_by_adult");
  if (input.externalEvidence.some((e) => e.area === "speech" && e.status === "pending_requirement")) {
    return out("deferred", "awaiting_external_evidence");
  }
  return out("unsupported", "no_reviewed_speech_tasks");
}

function bundleStatus(input: EvaluateDiscoveryCoverageInput): DiscoveryBundleStatus {
  if (input.finalized) return "complete";
  if (input.bundle.paused) return "paused";
  return input.sections.some((s) => s.status !== "pending") ? "in_progress" : "not_started";
}

/**
 * Evaluate a bundle's four-area coverage. Throws on inputs that would make
 * the result a lie: a snapshot report judged against a different blueprint,
 * a section key outside the contract (science, social studies, …) or given
 * twice, a closed section with no close reason, a closed academic section
 * with independent answers but no measurement, Speech learner servings.
 */
export function evaluateDiscoveryCoverage(input: EvaluateDiscoveryCoverageInput): DiscoveryBundleCoverage {
  const { bp, snapshotReport } = input;
  const hash = coverageBlueprintHash(bp);
  if (snapshotReport.blueprintVersion !== bp.version || snapshotReport.blueprintHash !== hash) {
    throw new Error(
      `discovery coverage: snapshot report was judged against ${snapshotReport.blueprintVersion} ` +
        `(${snapshotReport.blueprintHash}), not ${bp.version} (${hash})`,
    );
  }
  const byKey = new Map<DiscoverySectionKey, DiscoverySectionEvidence>();
  for (const ev of input.sections) {
    if (!(DISCOVERY_SECTION_KEYS as readonly string[]).includes(ev.key)) {
      throw new Error(`discovery coverage: "${String(ev.key)}" is not a Discovery section`);
    }
    if (byKey.has(ev.key)) throw new Error(`discovery coverage: section ${ev.key} given twice`);
    byKey.set(ev.key, ev);
  }

  const evaluate = (key: DiscoverySectionKey): SectionCoverage => {
    const section = blueprintSection(bp, key);
    const ev: DiscoverySectionEvidence = byKey.get(key) ?? { key, status: "pending", servings: [] };
    const snap = snapshotReport.sections.find((s) => s.section === key);
    if (!snap) throw new Error(`discovery coverage: snapshot report has no section ${key}`);
    switch (section.measure) {
      case "academic_irt":
        return evaluateAcademic(section, ev, snap, input);
      case "sel_task":
        return evaluateSel(section, ev, snap, input);
      case "communication_measure":
        return evaluateSpeech(section, ev, input);
    }
  };

  const math = evaluate("math");
  const reading: DiscoverySubdomainCoverage = { key: "reading", ...evaluate("ela.reading") };
  const writing: DiscoverySubdomainCoverage = { key: "writing", ...evaluate("ela.writing") };
  const ela: DiscoveryAreaCoverage = {
    key: "ela",
    ...rollUpElaCoverage(reading, writing),
    // Counts are summed; states are rolled up, never averaged.
    itemsIndependent: reading.itemsIndependent + writing.itemsIndependent,
    itemsNeeded: reading.itemsNeeded + writing.itemsNeeded,
    subdomains: [reading, writing],
  };

  const coverage: DiscoveryBundleCoverage = {
    bundleId: input.bundle.bundleId,
    coverageBlueprintVersion: bp.version,
    coverageBlueprintHash: hash,
    status: bundleStatus(input),
    resumable: !input.finalized,
    breaksTaken: input.bundle.breaksTaken,
    basis: "persisted",
    areas: [
      { key: "math", ...math },
      ela,
      { key: "speech", ...evaluate("speech") },
      { key: "sel", ...evaluate("sel") },
    ],
    evaluatedAt: input.bundle.evaluatedAt,
  };
  if (input.bundle.pausedAfterSection !== undefined) coverage.pausedAfterSection = input.bundle.pausedAfterSection;
  return coverage;
}
