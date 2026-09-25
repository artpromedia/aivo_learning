/**
 * Discovery COVERAGE blueprint `discovery-coverage/1` (implementation
 * contract §6, docs/assessment/four-area-discovery/IMPLEMENTATION-CONTRACT.md).
 *
 * Named "coverage blueprint" on purpose: "blueprint" alone already means the
 * bank item behind a generated presentation (baseline_generated_items
 * .blueprint_item_key, baseline-item-presenter.ts).
 *
 * The blueprint is the versioned, content-addressed statement of what a
 * four-area Discovery bundle must cover: which sections exist, which bank
 * subjects each one draws from, which measure each one uses, and the item
 * floors/caps. It owns NO vocabulary: areas, ELA subdomains, section keys and
 * the subject→area resolution all come from @aivo/aivo-intelligence-contracts
 * (`DISCOVERY_AREA_KEYS`, `DISCOVERY_SECTION_KEYS`, `discoveryAreaForSubject`),
 * so science / social studies are out of scope by construction — they resolve
 * to no area and therefore to no section.
 *
 * Invariants asserted at module load (`assertCoverageBlueprint`) so a broken
 * edit can never boot: exactly the four contract areas; ELA holds exactly the
 * reading + writing subdomains; every contract section exactly once; no bank
 * subject in two sections; every section's subjects resolve back to it.
 *
 * Pure: no DB, no IO. `coverageBlueprintHash` pins the exact policy a bundle
 * was evaluated against (persisted beside its coverage by the bundle wiring).
 */
import { createHash } from "node:crypto";
import { SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import {
  DISCOVERY_AREA_KEYS,
  DISCOVERY_AREA_SUBJECTS,
  DISCOVERY_SECTION_KEYS,
  ELA_SUBDOMAIN_KEYS,
  discoveryAreaForSubject,
  stableStringify,
  type DiscoveryAreaAssignment,
  type DiscoveryAreaKey,
  type DiscoverySectionKey,
  type ElaSubdomainKey,
  type SubjectId,
} from "@aivo/aivo-intelligence-contracts";
import type { BASELINE_EVIDENCE_TYPES } from "@aivo/db";
import { GRADE_WINDOW } from "./baseline-grade-window.js";

export const DISCOVERY_COVERAGE_BLUEPRINT_VERSION = "discovery-coverage/1";

/**
 * How a section's evidence is gathered and judged (contract §6):
 * - `academic_irt`: scored learner items on the academic IRT scale; the
 *   closed section's coverage is its evidence-sufficiency level (§4).
 * - `sel_task`: learner SEL responses, served as evidence and NEVER scored
 *   into an academic θ, plus governed adult observations.
 * - `communication_measure`: Speech. No learner tasks exist in this version;
 *   governed external (therapist/SLP) evidence is the only path.
 */
export const COVERAGE_MEASURES = ["academic_irt", "sel_task", "communication_measure"] as const;
export type CoverageMeasure = (typeof COVERAGE_MEASURES)[number];

/* ----------------------- Provisional policy (§9 Q4) --------------------- */
//
// Every constant below is a NEW policy value of discovery-coverage/1, shipped
// as a default and PROVISIONAL pending product + psychometrics sign-off
// (IMPLEMENTATION-CONTRACT §9 Q4). None is a normative cut score; each one
// changes only with a new blueprint version (the hash commits to them).

/** Per-section item cap, math (provisional, §9 Q4). */
export const DISCOVERY_V1_MATH_ITEM_CAP = 8;
/** Per-section item cap, ELA reading (provisional, §9 Q4). */
export const DISCOVERY_V1_READING_ITEM_CAP = 8;
/** Per-section item cap, ELA writing (provisional, §9 Q4). */
export const DISCOVERY_V1_WRITING_ITEM_CAP = 6;
/** Learner SEL tasks a section needs before it can be more than "assessing" (provisional, §9 Q4). */
export const DISCOVERY_V1_SEL_MIN_TASKS = 4;
/**
 * Prerequisite exploration depth below the enrolled grade: one approved
 * item per grade g-1 … max(0, g-depth) per academic section (provisional,
 * §9 Q4).
 */
export const DISCOVERY_V1_PREREQUISITE_DEPTH = 4;

/** The provisional constants above, listed for the inventory/report surfaces. */
export const DISCOVERY_V1_PROVISIONAL_POLICY = Object.freeze({
  blueprintVersion: DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
  signOff: "IMPLEMENTATION-CONTRACT §9 Q4 (product + psychometrics)",
  constants: Object.freeze({
    DISCOVERY_V1_MATH_ITEM_CAP,
    DISCOVERY_V1_READING_ITEM_CAP,
    DISCOVERY_V1_WRITING_ITEM_CAP,
    DISCOVERY_V1_SEL_MIN_TASKS,
    DISCOVERY_V1_PREREQUISITE_DEPTH,
  }),
});

/* -------------------------------- Shape --------------------------------- */

export type BaselineEvidenceType = (typeof BASELINE_EVIDENCE_TYPES)[number];

export interface CoverageBlueprintSection {
  key: DiscoverySectionKey;
  area: DiscoveryAreaKey;
  /** Present iff area === "ela". */
  subdomain?: ElaSubdomainKey;
  /** Canonical SubjectIds (contracts vocabulary) whose bank items belong here. */
  subjects: readonly SubjectId[];
  measure: CoverageMeasure;
  /** False when no learner task exists for the section in this version (Speech). */
  learnerTasks: boolean;
  /** Independent items / learner tasks the section needs (0 when there are no learner tasks). */
  minItems: number;
  /**
   * Per-section serving cap; null when the contract sets none (SEL — the
   * engine's hard MAX_ITEMS still bounds a run; the bundle wiring owns any
   * section cap it adds, as a new blueprint version).
   */
  maxItems: number | null;
  /** Prerequisite ladder depth below the enrolled grade (academic sections only; else 0). */
  prerequisiteDepth: number;
  /** True for the sections whose floors gate START (math + reading, as today); the rest become explicit states. */
  gatesStart: boolean;
  /** Governed external evidence that can stand for the section; null when none applies. */
  externalEvidence: { evidenceTypes: readonly BaselineEvidenceType[]; discipline: string } | null;
}

export interface DiscoveryCoverageBlueprint {
  version: string;
  /**
   * ± grades around the learner's grade that count as "in window": section
   * availability, the academic near pool and the age-appropriate SEL tasks
   * are all judged inside it. Carried here (not only read from the legacy
   * `GRADE_WINDOW`) so the content hash commits to it — a different window
   * changes coverage outcomes and must be a different blueprint.
   */
  gradeWindow: number;
  /** Administration order (contract §6 table order). */
  sections: readonly CoverageBlueprintSection[];
}

/* ------------------------------ Blueprint ------------------------------- */

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/**
 * THE v1 blueprint, exactly the contract §6 table. Subjects are copied from
 * `DISCOVERY_AREA_SUBJECTS` (never restated; copied so freezing this object
 * never freezes the contracts' own arrays), academic floors come from the
 * engine's `SUBJECT_THETA_MIN_ITEMS` (the subject-estimate minimum), and the
 * grade window is the existing readiness `GRADE_WINDOW` (±3) — reused, not a
 * new policy value.
 */
export const DISCOVERY_COVERAGE_BLUEPRINT_V1: DiscoveryCoverageBlueprint = deepFreeze<DiscoveryCoverageBlueprint>({
  version: DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
  gradeWindow: GRADE_WINDOW,
  sections: [
    {
      key: "math",
      area: "math",
      subjects: [...DISCOVERY_AREA_SUBJECTS.math],
      measure: "academic_irt",
      learnerTasks: true,
      minItems: SUBJECT_THETA_MIN_ITEMS,
      maxItems: DISCOVERY_V1_MATH_ITEM_CAP,
      prerequisiteDepth: DISCOVERY_V1_PREREQUISITE_DEPTH,
      gatesStart: true,
      externalEvidence: null,
    },
    {
      key: "ela.reading",
      area: "ela",
      subdomain: "reading",
      subjects: DISCOVERY_AREA_SUBJECTS.ela.filter((s) => s === "reading"),
      measure: "academic_irt",
      learnerTasks: true,
      minItems: SUBJECT_THETA_MIN_ITEMS,
      maxItems: DISCOVERY_V1_READING_ITEM_CAP,
      prerequisiteDepth: DISCOVERY_V1_PREREQUISITE_DEPTH,
      gatesStart: true,
      externalEvidence: null,
    },
    {
      key: "ela.writing",
      area: "ela",
      subdomain: "writing",
      subjects: DISCOVERY_AREA_SUBJECTS.ela.filter((s) => s === "writing"),
      measure: "academic_irt",
      learnerTasks: true,
      minItems: SUBJECT_THETA_MIN_ITEMS,
      maxItems: DISCOVERY_V1_WRITING_ITEM_CAP,
      prerequisiteDepth: DISCOVERY_V1_PREREQUISITE_DEPTH,
      gatesStart: false,
      externalEvidence: null,
    },
    {
      key: "sel",
      area: "sel",
      subjects: [...DISCOVERY_AREA_SUBJECTS.sel],
      measure: "sel_task",
      learnerTasks: true,
      minItems: DISCOVERY_V1_SEL_MIN_TASKS,
      maxItems: null,
      prerequisiteDepth: 0,
      gatesStart: false,
      externalEvidence: null,
    },
    {
      key: "speech",
      area: "speech",
      subjects: [...DISCOVERY_AREA_SUBJECTS.speech],
      measure: "communication_measure",
      learnerTasks: false,
      minItems: 0,
      maxItems: 0,
      prerequisiteDepth: 0,
      gatesStart: false,
      externalEvidence: { evidenceTypes: ["therapist_assessment"], discipline: "speech" },
    },
  ],
});

/* ------------------------------ Invariants ------------------------------ */

/** The section key an area assignment lands in (an ELA umbrella → reading; see sectionForBankSubject). */
function sectionKeyForAssignment(a: DiscoveryAreaAssignment): DiscoverySectionKey {
  switch (a.area) {
    case "math":
      return "math";
    case "ela":
      return a.subdomain === "writing" ? "ela.writing" : "ela.reading";
    case "speech":
      return "speech";
    case "sel":
      return "sel";
  }
}

/**
 * Throws when `bp` breaks a four-area invariant. Run at module load for V1
 * (so a broken edit cannot boot) and exported so tests can prove each rule
 * rejects a malformed blueprint.
 */
export function assertCoverageBlueprint(bp: DiscoveryCoverageBlueprint): void {
  const fail = (m: string): never => {
    throw new Error(`invalid coverage blueprint ${bp.version || "(unversioned)"}: ${m}`);
  };
  if (!bp.version) fail("version is required");
  if (!Number.isInteger(bp.gradeWindow) || bp.gradeWindow < 0) fail("gradeWindow must be a non-negative integer");

  const keys = bp.sections.map((s) => s.key);
  if (new Set(keys).size !== keys.length) fail(`duplicate section keys (${keys.join(", ")})`);
  const expected = [...DISCOVERY_SECTION_KEYS].sort();
  if (JSON.stringify([...keys].sort()) !== JSON.stringify(expected)) {
    fail(`sections must be exactly ${expected.join(", ")} (got ${keys.join(", ")})`);
  }

  const areas = [...new Set(bp.sections.map((s) => s.area))].sort();
  if (JSON.stringify(areas) !== JSON.stringify([...DISCOVERY_AREA_KEYS].sort())) {
    fail(`must cover exactly the four areas ${DISCOVERY_AREA_KEYS.join(", ")} (got ${areas.join(", ")})`);
  }

  const ela = bp.sections.filter((s) => s.area === "ela");
  const elaSubdomains = ela.map((s) => s.subdomain ?? "(none)").sort();
  if (JSON.stringify(elaSubdomains) !== JSON.stringify([...ELA_SUBDOMAIN_KEYS].sort())) {
    fail(`ELA must hold exactly the ${ELA_SUBDOMAIN_KEYS.join(" + ")} subdomains (got ${elaSubdomains.join(", ")})`);
  }
  for (const s of bp.sections) {
    if (s.area !== "ela" && s.subdomain !== undefined) fail(`${s.key}: only ELA sections carry a subdomain`);
  }

  const owner = new Map<string, DiscoverySectionKey>();
  for (const s of bp.sections) {
    if (s.subjects.length === 0) fail(`${s.key}: names no subject`);
    for (const subject of s.subjects) {
      const prior = owner.get(subject);
      if (prior) fail(`subject "${subject}" is in two sections (${prior}, ${s.key})`);
      owner.set(subject, s.key);
      const assignment = discoveryAreaForSubject(subject);
      if (!assignment || sectionKeyForAssignment(assignment) !== s.key) {
        fail(`${s.key}: subject "${subject}" does not resolve to this section`);
      }
    }
    if (s.measure === "academic_irt" && s.area !== "math" && s.area !== "ela") {
      fail(`${s.key}: only math/ELA sections use the academic IRT measure`);
    }
    if (s.area !== "math" && s.area !== "ela" && s.prerequisiteDepth !== 0) {
      fail(`${s.key}: prerequisite exploration is academic only`);
    }
    if (!Number.isInteger(s.minItems) || s.minItems < 0) fail(`${s.key}: minItems must be a non-negative integer`);
    if (s.learnerTasks && s.minItems === 0) fail(`${s.key}: a section with learner tasks needs a minimum`);
    if (s.maxItems !== null && s.maxItems < s.minItems) fail(`${s.key}: maxItems is below minItems`);
  }
  for (const area of DISCOVERY_AREA_KEYS) {
    const covered = bp.sections.filter((s) => s.area === area).flatMap((s) => [...s.subjects]).sort();
    if (JSON.stringify(covered) !== JSON.stringify([...DISCOVERY_AREA_SUBJECTS[area]].sort())) {
      fail(`area ${area} must draw exactly from ${DISCOVERY_AREA_SUBJECTS[area].join(", ")}`);
    }
  }
}

assertCoverageBlueprint(DISCOVERY_COVERAGE_BLUEPRINT_V1);

/* ------------------------------- Helpers -------------------------------- */

/** `sha256:<hex64>` of the canonical (recursively key-sorted) blueprint JSON. */
export function coverageBlueprintHash(bp: DiscoveryCoverageBlueprint): string {
  return `sha256:${createHash("sha256").update(stableStringify(bp)).digest("hex")}`;
}

export const DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH = coverageBlueprintHash(DISCOVERY_COVERAGE_BLUEPRINT_V1);

/**
 * Bank subject spelling (raw `assessment_bank_items.subject`, legacy alias or
 * canonical id) → Discovery section key, or null for everything outside the
 * four areas (science, social studies, …), which the Discovery selection
 * never administers and coverage never counts.
 *
 * An ELA-umbrella spelling (`ela`, `English Language Arts`) is the historical
 * READING key — the same fold @aivo/scoring `canonicalSubjectKey` and the
 * contracts' `legacyInferredCoverage` apply — so an umbrella-labelled item is
 * reading evidence and never writing evidence.
 */
export function sectionForBankSubject(subject: string | null | undefined): DiscoverySectionKey | null {
  const assignment = discoveryAreaForSubject(subject);
  return assignment ? sectionKeyForAssignment(assignment) : null;
}

/** The blueprint's section for a key (every contract key exists — asserted at load). */
export function blueprintSection(
  bp: DiscoveryCoverageBlueprint,
  key: DiscoverySectionKey,
): CoverageBlueprintSection {
  const section = bp.sections.find((s) => s.key === key);
  if (!section) throw new Error(`coverage blueprint ${bp.version} has no section ${key}`);
  return section;
}

/** Blueprint minimum per section — the `itemsNeeded` a coverage record (or the contracts' legacy rule) carries. */
export function coverageItemsNeeded(bp: DiscoveryCoverageBlueprint): Record<DiscoverySectionKey, number> {
  const out = {} as Record<DiscoverySectionKey, number>;
  for (const key of DISCOVERY_SECTION_KEYS) out[key] = blueprintSection(bp, key).minItems;
  return out;
}
