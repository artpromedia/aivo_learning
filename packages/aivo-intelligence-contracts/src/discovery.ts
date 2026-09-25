/**
 * Four-area Discovery baseline vocabulary (V1.6 additive — implementation
 * contract §2.1, docs/assessment/four-area-discovery/IMPLEMENTATION-CONTRACT.md).
 *
 * The Discovery baseline has EXACTLY four top-level areas, in this order:
 * Math, ELA (reading + writing subdomains), Speech and SEL. Science and
 * social studies are curriculum subjects, never Discovery areas: they are
 * never administered by the Discovery selection, never count toward
 * coverage and never block completion.
 *
 * Invariants enforced by shape and by the pure helpers below:
 * - Area keys are NOT subject ids. `ela` spans the `reading` + `writing`
 *   SubjectIds; `sel` is the `social` SubjectId (Harmony). `social-studies`
 *   is a different subject and maps to NO area — ever.
 * - Coverage is a closed state vocabulary with closed machine reasons; a
 *   missing, partial, inaccessible, unsupported or deferred area is a
 *   visible typed state, never a blank or a zero.
 * - The ELA roll-up is NEVER an average: both subdomains are always carried
 *   so every surface renders the two-part label, and the area state follows
 *   one precedence rule (`rollUpElaCoverage`).
 * - The legacy rule (1.0 revisions with no persisted coverage) exists once,
 *   here (`legacyInferredCoverage`), so the server projector and a client
 *   talking to a 1.0 server can never disagree.
 *
 * Zero-dependency (React Native safe); Zod mirrors live in `./schema`.
 */

import { canonicalizeSubject, type SubjectId } from "./vocabulary.js";

/* -------------------------------- Areas -------------------------------- */

/** The only four Discovery areas, in display AND wire order. */
export const DISCOVERY_AREA_KEYS = ["math", "ela", "speech", "sel"] as const;
export type DiscoveryAreaKey = (typeof DISCOVERY_AREA_KEYS)[number];

/** ELA subdomains, in display and wire order. */
export const ELA_SUBDOMAIN_KEYS = ["reading", "writing"] as const;
export type ElaSubdomainKey = (typeof ELA_SUBDOMAIN_KEYS)[number];

/**
 * Areas measured on an academic IRT scale. Speech and SEL use their own
 * measures, so an academic placement can only ever belong to one of these
 * (an academic `social` placement is never an SEL result).
 */
export const ACADEMIC_DISCOVERY_AREA_KEYS = ["math", "ela"] as const satisfies readonly DiscoveryAreaKey[];
export type AcademicDiscoveryAreaKey = (typeof ACADEMIC_DISCOVERY_AREA_KEYS)[number];

/**
 * Area → canonical SubjectIds (vocabulary.ts). SEL's canonical subject id is
 * `social` (Harmony); `social-studies` is a DIFFERENT subject and maps to no
 * area.
 */
export const DISCOVERY_AREA_SUBJECTS: Readonly<Record<DiscoveryAreaKey, readonly SubjectId[]>> = {
  math: ["math"],
  ela: ["reading", "writing"],
  speech: ["speech"],
  sel: ["social"],
} as const;

/**
 * Discovery section keys (coverage blueprint `discovery-coverage/1`): one per
 * non-ELA area plus one per ELA subdomain, in display order. Used wherever a
 * consumer names missing evidence at section granularity.
 */
export const DISCOVERY_SECTION_KEYS = ["math", "ela.reading", "ela.writing", "speech", "sel"] as const;
export type DiscoverySectionKey = (typeof DISCOVERY_SECTION_KEYS)[number];

/** Where a subject spelling lands in the Discovery baseline. */
export interface DiscoveryAreaAssignment {
  area: DiscoveryAreaKey;
  /** Present only for a SPECIFIC ELA subject; an ELA umbrella spelling has none. */
  subdomain?: ElaSubdomainKey;
}

/**
 * Normalized spellings that name the WHOLE ELA area (Sage's umbrella domain).
 * They never resolve to a subdomain: reading evidence is never reused as
 * writing evidence, and an umbrella request is not a reading request.
 */
const ELA_UMBRELLA_SPELLINGS: ReadonlySet<string> = new Set([
  "ela",
  "english",
  "english language arts",
  "language arts",
  "reading & writing",
]);

/**
 * Brand-domain spellings (the @aivo/scoring `canonicalSubjectKey` vocabulary
 * and the ai-svc chapter domains) that `canonicalizeSubject` does not know.
 * Kept here — not in LEGACY_SUBJECT_ALIASES — so the canonical 1:1 alias
 * table and its Python twin (mastery-svc codecs) stay unchanged. Chrono's
 * domain label is listed so a social-studies request is RECOGNIZED as
 * social studies (and so can never be resolved to SEL).
 */
const DISCOVERY_SUBJECT_SPELLINGS: Readonly<Record<string, SubjectId>> = {
  "social emotional": "social",
  "social emotional learning": "social",
  "speech & language": "speech",
  "speech & language therapy": "speech",
  "speech language": "speech",
  "speech language therapy": "speech",
  "history & social studies": "social-studies",
};

/** Lowercase, `_`/`-` → space, `and` → `&`, collapsed whitespace. */
function normalizeSubjectSpelling(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+and\s+/g, " & ")
    .replace(/\s+/g, " ");
}

const AREA_BY_SUBJECT: ReadonlyMap<SubjectId, DiscoveryAreaAssignment> = new Map<
  SubjectId,
  DiscoveryAreaAssignment
>([
  ["math", { area: "math" }],
  ["reading", { area: "ela", subdomain: "reading" }],
  ["writing", { area: "ela", subdomain: "writing" }],
  ["speech", { area: "speech" }],
  ["social", { area: "sel" }],
]);

/** How one subject spelling resolves against the canonical vocabulary and the four areas. */
export interface DiscoverySubjectResolution {
  /**
   * False only for a spelling nothing here knows (free text): every other
   * field is then null/false, and what it means is the caller's decision —
   * never guessed.
   */
  recognized: boolean;
  /**
   * The canonical SubjectId; null for an ELA umbrella spelling (it spans
   * reading AND writing) and for an unrecognized spelling.
   */
  canonical: SubjectId | null;
  /** True for a spelling naming the WHOLE ELA area (no single subject, no subdomain). */
  umbrella: boolean;
  /** Discovery area (+ ELA subdomain); null for science, social studies, every other subject. */
  assignment: DiscoveryAreaAssignment | null;
}

/**
 * THE subject-spelling resolver: any spelling (canonical SubjectId, legacy
 * alias, @aivo/scoring key or brand-domain label) → canonical subject,
 * ELA-umbrella flag and Discovery area (+ ELA subdomain).
 *
 * Goes through `canonicalizeSubject` for everything but the ELA umbrella and
 * the brand-domain spellings above. `science`, `social-studies`
 * (`social_studies`, `Social Studies`, `History & Social Studies`) and every
 * other non-Discovery subject resolve to their SubjectId with no area. A
 * consumer that pins a resolved subject (the instructional context's
 * `subjectRequested`) checks it against this, so social studies can never be
 * carried as SEL nor science as math.
 */
export function resolveDiscoverySubject(subject: string | null | undefined): DiscoverySubjectResolution {
  const unrecognized: DiscoverySubjectResolution = {
    recognized: false,
    canonical: null,
    umbrella: false,
    assignment: null,
  };
  if (subject == null) return unrecognized;
  const normalized = normalizeSubjectSpelling(subject);
  if (normalized.length === 0) return unrecognized;
  if (ELA_UMBRELLA_SPELLINGS.has(normalized)) {
    return { recognized: true, canonical: null, umbrella: true, assignment: { area: "ela" } };
  }
  const canonical =
    DISCOVERY_SUBJECT_SPELLINGS[normalized] ??
    canonicalizeSubject(subject) ??
    canonicalizeSubject(normalized.replace(/ /g, "-"));
  if (canonical === null) return unrecognized;
  const assignment = AREA_BY_SUBJECT.get(canonical);
  return { recognized: true, canonical, umbrella: false, assignment: assignment ? { ...assignment } : null };
}

/**
 * Any subject spelling (canonical SubjectId, legacy alias, @aivo/scoring key
 * or brand-domain label) → Discovery area (+ ELA subdomain), or null — the
 * `assignment` of `resolveDiscoverySubject`. `science`, `social-studies`
 * (`social_studies`, `history`, …) and every other subject → null.
 */
export function discoveryAreaForSubject(
  subject: string | null | undefined,
): DiscoveryAreaAssignment | null {
  return resolveDiscoverySubject(subject).assignment;
}

/* ------------------------------- Coverage ------------------------------ */

export const COVERAGE_STATES = [
  "not_started",
  "assessing",
  "sufficient",
  "provisional",
  "insufficient",
  "inaccessible",
  "unsupported",
  "deferred",
] as const;
export type CoverageState = (typeof COVERAGE_STATES)[number];

/** States that count toward "n of 4 areas" in the header. */
export const COUNTED_COVERAGE_STATES = ["sufficient", "provisional"] as const satisfies readonly CoverageState[];
export type CountedCoverageState = (typeof COUNTED_COVERAGE_STATES)[number];

/** True for the states that count toward "n of 4 areas" (never for unknown input). */
export function isCountedCoverageState(state: unknown): state is CountedCoverageState {
  return typeof state === "string" && (COUNTED_COVERAGE_STATES as readonly string[]).includes(state);
}

/** Closed reason vocabulary (machine codes; copy lives in i18n catalogs). */
export const COVERAGE_REASONS = [
  "section_pending",
  "section_active",
  "paused_below_minimum",
  "stopped_precise",
  "stopped_stable",
  "stopped_item_cap",
  "bank_exhausted",
  "floor_bound",
  "ceiling_bound",
  "finalized_early",
  "skip_streak",
  "access_barrier",
  "no_items_for_grade",
  "no_items_for_access_path",
  "no_items_for_language",
  "no_reviewed_speech_tasks",
  "no_age_appropriate_sel_tasks",
  "learner_tasks_only",
  "adult_observation_only",
  "learner_and_adult_evidence",
  "external_evidence_governed",
  "awaiting_external_evidence",
  "deferred_by_adult",
  "legacy_placement_inferred",
  "legacy_academic_items_only",
] as const;
export type CoverageReason = (typeof COVERAGE_REASONS)[number];

export const DISCOVERY_BUNDLE_STATUSES = ["not_started", "in_progress", "paused", "complete"] as const;
export type DiscoveryBundleStatus = (typeof DISCOVERY_BUNDLE_STATUSES)[number];

/**
 * Where a bundle's coverage came from: `persisted` (evaluated and stored by
 * the coverage evaluator) or `legacy_inferred` (a 1.0 revision with no
 * persisted coverage, projected through `legacyInferredCoverage`).
 */
export const COVERAGE_BASES = ["persisted", "legacy_inferred"] as const;
export type CoverageBasis = (typeof COVERAGE_BASES)[number];

export interface DiscoverySubdomainCoverage {
  key: ElaSubdomainKey;
  state: CoverageState;
  reason: CoverageReason;
  /** Independent (unsupported, non-skipped, non-barrier) items counted toward coverage. */
  itemsIndependent: number;
  /** Blueprint minimum for this section. */
  itemsNeeded: number;
}

export interface DiscoveryAreaCoverage {
  key: DiscoveryAreaKey;
  state: CoverageState;
  reason: CoverageReason;
  itemsIndependent: number;
  itemsNeeded: number;
  /** Present iff key === "ela", and then exactly [reading, writing]. */
  subdomains?: DiscoverySubdomainCoverage[];
}

export interface DiscoveryBundleCoverage {
  /** adaptive_baseline_sessions.id */
  bundleId: string;
  /** e.g. "discovery-coverage/1" (the handoff wire's `blueprintVersion`). */
  coverageBlueprintVersion: string;
  /** `sha256:<hex64>` of the canonical blueprint JSON. */
  coverageBlueprintHash: string;
  status: DiscoveryBundleStatus;
  resumable: boolean;
  breaksTaken: number;
  pausedAfterSection?: number;
  basis: CoverageBasis;
  /** EXACTLY 4, in DISCOVERY_AREA_KEYS order (enforced by the Zod schema). */
  areas: DiscoveryAreaCoverage[];
  /** RFC3339 time the coverage was evaluated. */
  evaluatedAt: string;
}

/**
 * Precedence among NON-counted subdomain states when ELA is not fully
 * counted, highest first. `sufficient` / `provisional` never appear here.
 */
export const ELA_ROLLUP_PRECEDENCE = [
  "assessing",
  "insufficient",
  "deferred",
  "inaccessible",
  "unsupported",
  "not_started",
] as const satisfies readonly CoverageState[];

/**
 * ELA roll-up — NEVER an average.
 *
 * - Both subdomains counted → `sufficient` iff both are sufficient, else
 *   `provisional`.
 * - Otherwise the area takes the non-counted subdomain state with the
 *   highest precedence: assessing > insufficient > deferred > inaccessible >
 *   unsupported > not_started.
 *
 * The area's reason is the reason of the subdomain whose state it took
 * (the provisional one when exactly one of two counted subdomains is
 * provisional); when both subdomains share that state, reading's reason
 * (ELA_SUBDOMAIN_KEYS order) wins. Subdomains are always carried on the
 * area so UIs render the two-part label.
 */
export function rollUpElaCoverage(
  reading: DiscoverySubdomainCoverage,
  writing: DiscoverySubdomainCoverage,
): Pick<DiscoveryAreaCoverage, "state" | "reason"> {
  if (reading.key !== "reading" || writing.key !== "writing") {
    throw new TypeError("rollUpElaCoverage expects the reading then the writing subdomain");
  }
  const pair = [reading, writing] as const;
  if (isCountedCoverageState(reading.state) && isCountedCoverageState(writing.state)) {
    const governing = pair.find((s) => s.state === "provisional");
    return governing
      ? { state: "provisional", reason: governing.reason }
      : { state: "sufficient", reason: reading.reason };
  }
  const rank = (s: DiscoverySubdomainCoverage): number =>
    (ELA_ROLLUP_PRECEDENCE as readonly CoverageState[]).indexOf(s.state);
  let governing: DiscoverySubdomainCoverage | null = null;
  for (const s of pair) {
    if (isCountedCoverageState(s.state)) continue;
    if (governing === null || rank(s) < rank(governing)) governing = s;
  }
  // Unreachable: at least one subdomain is non-counted on this branch.
  if (governing === null) throw new Error("ELA roll-up found no governing subdomain");
  return { state: governing.state, reason: governing.reason };
}

/** Identity + blueprint facts the legacy rule cannot infer from placements. */
export interface LegacyCoverageContext {
  bundleId: string;
  coverageBlueprintVersion: string;
  coverageBlueprintHash: string;
  status: DiscoveryBundleStatus;
  resumable: boolean;
  breaksTaken: number;
  pausedAfterSection?: number;
  evaluatedAt: string;
  /** Blueprint minimum per section (the blueprint lives in assessment-svc). */
  itemsNeeded: Readonly<Record<DiscoverySectionKey, number>>;
}

/**
 * THE single legacy rule (1.0 revisions with no persisted coverage). Used by
 * the server projector; clients use it ONLY when talking to a 1.0 server.
 *
 * - math / reading / writing: an existing placement → `provisional` (reason
 *   `legacy_placement_inferred`), else `not_started` (`section_pending`).
 *   An ELA umbrella placement key (`ela`) is the historical READING key
 *   (@aivo/scoring and LEGACY_SUBJECT_ALIASES both fold it to reading); it
 *   never stands in for writing.
 * - speech / sel → `not_started`. An academic `social` or `speech` placement
 *   sets reason `legacy_academic_items_only` and is NEVER a Speech/SEL
 *   result.
 * - The ELA area state follows `rollUpElaCoverage`; its counts are the sum
 *   of its subdomains' counts (counts are summed, states never are).
 * - Legacy bundles counted nothing against a coverage blueprint, so
 *   `itemsIndependent` is 0 everywhere; the inferred state rides on the
 *   reason and on `basis: "legacy_inferred"` — never render legacy counts as
 *   evidence volume.
 * - Science / social studies / every other key is ignored.
 */
export function legacyInferredCoverage(
  placementSubjectKeys: readonly string[],
  ctx: LegacyCoverageContext,
): DiscoveryBundleCoverage {
  const measured = new Set<DiscoverySectionKey>();
  const academicOnly = new Set<"speech" | "sel">();
  for (const key of placementSubjectKeys) {
    const assignment = discoveryAreaForSubject(key);
    if (!assignment) continue;
    switch (assignment.area) {
      case "math":
        measured.add("math");
        break;
      case "ela":
        measured.add(assignment.subdomain === "writing" ? "ela.writing" : "ela.reading");
        break;
      case "speech":
      case "sel":
        academicOnly.add(assignment.area);
        break;
    }
  }

  const academicSection = (section: DiscoverySectionKey) => ({
    state: (measured.has(section) ? "provisional" : "not_started") as CoverageState,
    reason: (measured.has(section) ? "legacy_placement_inferred" : "section_pending") as CoverageReason,
    itemsIndependent: 0,
    itemsNeeded: ctx.itemsNeeded[section],
  });
  const nonAcademicArea = (area: "speech" | "sel"): DiscoveryAreaCoverage => ({
    key: area,
    state: "not_started",
    reason: academicOnly.has(area) ? "legacy_academic_items_only" : "section_pending",
    itemsIndependent: 0,
    itemsNeeded: ctx.itemsNeeded[area],
  });

  const reading: DiscoverySubdomainCoverage = { key: "reading", ...academicSection("ela.reading") };
  const writing: DiscoverySubdomainCoverage = { key: "writing", ...academicSection("ela.writing") };
  const ela: DiscoveryAreaCoverage = {
    key: "ela",
    ...rollUpElaCoverage(reading, writing),
    itemsIndependent: reading.itemsIndependent + writing.itemsIndependent,
    itemsNeeded: reading.itemsNeeded + writing.itemsNeeded,
    subdomains: [reading, writing],
  };

  const coverage: DiscoveryBundleCoverage = {
    bundleId: ctx.bundleId,
    coverageBlueprintVersion: ctx.coverageBlueprintVersion,
    coverageBlueprintHash: ctx.coverageBlueprintHash,
    status: ctx.status,
    resumable: ctx.resumable,
    breaksTaken: ctx.breaksTaken,
    basis: "legacy_inferred",
    areas: [
      { key: "math", ...academicSection("math") },
      ela,
      nonAcademicArea("speech"),
      nonAcademicArea("sel"),
    ],
    evaluatedAt: ctx.evaluatedAt,
  };
  if (ctx.pausedAfterSection !== undefined) coverage.pausedAfterSection = ctx.pausedAfterSection;
  return coverage;
}
