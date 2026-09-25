/**
 * THE learner-profile projection module (four-area Discovery implementation
 * contract §3): every audience-specific wire built from the governing
 * learner_adaptive_profiles revision lives here, so the family view and the
 * care-team view can never derive areas, supports or dates two ways.
 *
 *   projectCareTeamView   GET …/profile/care-team-view  → RoleScopedPlacementSummary
 *   (Phase 3 adds the family-learning-profile/2.0 projector beside it.)
 *
 * Pure: no I/O, no clock beyond the `now` it is handed. Built by ALLOWLIST —
 * every field below is copied on purpose from the revision; nothing is
 * produced by deleting keys from a larger payload, so a column added to the
 * revision later can never leak onto a care-team wire by default. Guardian
 * acknowledgement actors/notes, review notes, field provenance, evidence ids,
 * parent-reported context and independent-vs-supported levels have no field
 * here at all.
 *
 * Four-area rules (contracts `discovery.ts`):
 *   - exactly four areas, in DISCOVERY_AREA_KEYS order; placement keys map to
 *     areas only through `discoveryAreaForSubject` (science / social studies
 *     map to none and never appear);
 *   - an area's evidence state is the persisted Discovery coverage when the
 *     revision carries a valid one, else THE legacy rule's area states
 *     (`legacyInferredCoverage`: a placement row → provisional, ELA rolled
 *     up) — a persisted value that fails the schema is reported, never
 *     silently replaced;
 *   - ELA is never "reading": its class target and instructional start come
 *     only from EVIDENCED subdomains — the reading AND writing rows, each its
 *     own placement, and only when the ELA roll-up counts (both subdomains
 *     evidenced); the start is then the lower of the two (contract §9 Q10).
 *     Writing without evidence is said by the area's state (the roll-up),
 *     never by reusing reading's value; an umbrella `ela` placement is the
 *     historical READING key, exactly as the legacy rule reads it;
 *   - Speech and SEL never carry a class target or instructional start.
 */
import {
  CARE_TEAM_ROLES,
  DISCOVERY_AREA_KEYS,
  OMITTED_GROUPS,
  OPERATIONAL_GRADE_BANDS,
  discoveryAreaForSubject,
  isCountedCoverageState,
  type CareTeamRole,
  type CommunicationProfile,
  type CoverageState,
  type DiscoveryAreaKey,
  type RoleScopedAreaSummary,
  type RoleScopedPlacementSummary,
  type SelProfile,
} from "@aivo/aivo-intelligence-contracts";
import {
  communicationProfileSchema,
  discoveryBundleCoverageSchema,
  selProfileSchema,
} from "@aivo/aivo-intelligence-contracts/schema";

/** The revision fields the care-team projection may read — nothing else is in scope. */
export interface CareTeamProjectionRevision {
  id: string;
  profileVersion: number;
  academicPlacements: unknown;
  accessProfile: unknown;
  accommodations: unknown;
  reviewedAt: Date | string | null;
  effectiveAt: Date | string | null;
  createdAt: Date | string;
  /** Persisted Discovery coverage (discovery_coverage, contract §8 0296). Absent / NULL = legacy row. */
  discoveryCoverage?: unknown;
  /** Governed measured Speech section (speech_profile, contract §8 0300 — lands with its producer). */
  speechProfile?: unknown;
  /** Governed SEL section (sel_profile, contract §8 0300 — lands with its producer). */
  selProfile?: unknown;
}

export interface CareTeamProjectionLearner {
  /** learners.name — only its first token (a first name) is projected. */
  name: string | null;
}

/** The authorization facts the projection obeys (an allowed care_team_view decision). */
export interface CareTeamProjectionDecision {
  audience: string;
  fingerprint: string;
  tiers: Readonly<Record<string, boolean>>;
}

/** A schema issue, as paths and codes only — never the offending value (learner data). */
export interface ProjectionIssue {
  path: string;
  code: string;
}

export interface CareTeamProjectionOptions {
  /**
   * Called when the revision carries a persisted Discovery coverage that
   * fails the contracts schema. The area states then come from the legacy
   * rule over the revision's placement keys — reported through this hook
   * (the route logs it), never a silent fallback.
   */
  onInvalidPersistedCoverage?: (issues: ProjectionIssue[]) => void;
}

/**
 * Neutral learner label when learners.name has no first token (the column is
 * NOT NULL but may be blank) — the services' established fallback, so a
 * legitimate reader never gets a 500 for a blank name.
 */
export const CARE_TEAM_LEARNER_LABEL_FALLBACK = "Learner";

/* ------------------------------ Supports ------------------------------- */

/**
 * Access supports → support catalog keys (snake_case; copy lives in the
 * clients' i18n catalogs). Only explicit AccessProfile facts produce a key;
 * an absent or false flag produces nothing.
 */
const ACCESS_SUPPORT_KEYS: ReadonlyArray<readonly [string, (a: Record<string, unknown>) => boolean]> = [
  ["read_aloud", (a) => a.requiresReadAloud === true],
  ["audio_support", (a) => a.audioSupportRequired === true],
  ["visual_schedule", (a) => a.requiresVisualSchedule === true],
  ["sensory_breaks", (a) => a.requiresSensoryBreaks === true],
  ["aac", (a) => a.requiresAAC === true],
  ["reduced_motion", (a) => a.reducedMotion === true],
  ["short_instruction_chunks", (a) => a.instructionChunkSize === "short"],
  // 1 is the learner's unextended pace; anything above it is extended time.
  ["extended_processing_time", (a) => typeof a.processingTimeMultiplier === "number" && a.processingTimeMultiplier > 1],
];

/**
 * Accommodation sources that are ordinary instructional supports. IEP- and
 * therapist-sourced accommodations are clinical records (the
 * `clinical_supports` tier); an unknown source is treated as clinical.
 */
const NON_CLINICAL_ACCOMMODATION_SOURCES: ReadonlySet<string> = new Set(["parent", "teacher", "baseline", "system"]);

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function nonEmpty(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function unique(values: Iterable<string>): string[] {
  return [...new Set(values)];
}

/** Instructional supports for the academic areas, split by the tier each needs. */
function instructionalSupports(revision: CareTeamProjectionRevision, clinical: boolean): string[] {
  const access = record(revision.accessProfile);
  const out: string[] = ACCESS_SUPPORT_KEYS.filter(([, applies]) => applies(access)).map(([key]) => key);
  const entries = Array.isArray(revision.accommodations) ? revision.accommodations : [];
  for (const raw of entries) {
    const entry = record(raw);
    const text = nonEmpty(entry.accommodation);
    if (!text) continue;
    const source = typeof entry.source === "string" ? entry.source : "";
    if (NON_CLINICAL_ACCOMMODATION_SOURCES.has(source) || clinical) out.push(text);
  }
  return unique(out);
}

/* ------------------------------ Evidence ------------------------------- */

const RFC3339_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isoOrNull(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value === "string" && RFC3339_RE.test(value) && Number.isFinite(Date.parse(value))) return value;
  return null;
}

function oldestIso(values: Array<string | null>): string | null {
  const dated = values.filter((v): v is string => v !== null);
  if (dated.length === 0) return null;
  return dated.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b));
}

type SectionKey = "math" | "ela.reading" | "ela.writing";

/** The placement row standing for each academic section (canonical key first, then an alias). */
function placementsBySection(academicPlacements: unknown): Map<SectionKey, Record<string, unknown>> {
  const placements = record(academicPlacements);
  const chosen = new Map<SectionKey, { exact: boolean; placement: Record<string, unknown> }>();
  for (const key of Object.keys(placements).sort()) {
    const assignment = discoveryAreaForSubject(key);
    if (!assignment) continue;
    let section: SectionKey;
    if (assignment.area === "math") section = "math";
    else if (assignment.area === "ela") section = assignment.subdomain === "writing" ? "ela.writing" : "ela.reading";
    else continue; // an academic `speech` / `social` placement is never a Speech/SEL result
    const exact = key === "math" || key === "reading" || key === "writing";
    const current = chosen.get(section);
    if (!current || (exact && !current.exact)) chosen.set(section, { exact, placement: record(placements[key]) });
  }
  return new Map([...chosen].map(([section, c]) => [section, c.placement]));
}

type AreaStates = Readonly<Record<DiscoveryAreaKey, CoverageState>>;

/**
 * THE legacy rule's AREA STATES (contracts `legacyInferredCoverage`) — the
 * only part of that rule this DTO carries — for a revision with no persisted
 * coverage: a math / reading / writing section with a placement row is
 * `provisional`, else `not_started`; ELA follows the contracts roll-up, which
 * over those two states counts only when BOTH subdomains do; Speech and SEL
 * are `not_started` (an academic `speech` / `social` placement is never their
 * result). Derived from the same `discoveryAreaForSubject` section presence
 * without building a DiscoveryBundleCoverage whose identity and count fields
 * (bundle id, blueprint hash, status, itemsNeeded) this module cannot know.
 * The pure tests pin parity with `legacyInferredCoverage` over every key set.
 */
function legacyAreaStates(sections: ReadonlyMap<SectionKey, unknown>): AreaStates {
  const measured = (section: SectionKey): CoverageState => (sections.has(section) ? "provisional" : "not_started");
  const reading = measured("ela.reading");
  const writing = measured("ela.writing");
  return {
    math: measured("math"),
    ela: isCountedCoverageState(reading) && isCountedCoverageState(writing) ? "provisional" : "not_started",
    speech: "not_started",
    sel: "not_started",
  };
}

/**
 * Every area's evidence state: the persisted bundle coverage when the
 * revision carries a valid one (the schema guarantees exactly the four areas
 * in order), else the legacy rule. A persisted value that is present but
 * fails the schema is reported through `onInvalid` before the legacy rule
 * decides — never a silent substitute.
 */
function areaStatesFor(
  revision: CareTeamProjectionRevision,
  sections: ReadonlyMap<SectionKey, unknown>,
  onInvalid: CareTeamProjectionOptions["onInvalidPersistedCoverage"],
): AreaStates {
  if (revision.discoveryCoverage !== undefined && revision.discoveryCoverage !== null) {
    const persisted = discoveryBundleCoverageSchema.safeParse(revision.discoveryCoverage);
    if (persisted.success) {
      return Object.fromEntries(persisted.data.areas.map((a) => [a.key, a.state])) as unknown as AreaStates;
    }
    onInvalid?.(persisted.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })));
  }
  return legacyAreaStates(sections);
}

/** Lowest of the instructional levels on the whole-grade ladder; null when they cannot be ordered. */
function lowestLevel(levels: string[]): string | null {
  if (levels.length === 0) return null;
  if (new Set(levels).size === 1) return levels[0];
  const ladder = OPERATIONAL_GRADE_BANDS as readonly string[];
  const ranks = levels.map((l) => ladder.indexOf(l));
  if (ranks.some((r) => r < 0)) return null;
  return levels[ranks.indexOf(Math.min(...ranks))];
}

/* ------------------------------ Sections ------------------------------- */

function parsedSpeech(revision: CareTeamProjectionRevision): CommunicationProfile | null {
  const parsed = communicationProfileSchema.safeParse(revision.speechProfile);
  return parsed.success ? (parsed.data as CommunicationProfile) : null;
}

function parsedSel(revision: CareTeamProjectionRevision): SelProfile | null {
  const parsed = selProfileSchema.safeParse(revision.selProfile);
  return parsed.success ? (parsed.data as SelProfile) : null;
}

/**
 * First whitespace token of the learner's name — a first name, never the full
 * name; the neutral fallback when there is none (a blank name).
 */
export function careTeamLearnerLabel(name: string | null | undefined): string {
  const first = typeof name === "string" ? name.trim().split(/\s+/)[0] : "";
  return first && first.length > 0 ? first : CARE_TEAM_LEARNER_LABEL_FALLBACK;
}

/**
 * The reading demand a care-team reader may see: the governed
 * `accessProfile.readingAccessLevel` — the planner's reading-demand floor
 * (@aivo/pedagogy access-plan) — only when it is a whole-grade operational
 * band. A sentinel (the synthesizer's "not_assessed") or any other
 * non-band value is `null`, never sent as if it were a level (contract §9 Q17).
 */
function readingDemandOf(accessProfile: unknown): string | null {
  const value = nonEmpty(record(accessProfile).readingAccessLevel);
  return value !== null && (OPERATIONAL_GRADE_BANDS as readonly string[]).includes(value) ? value : null;
}

/* ------------------------------ Projector ------------------------------ */

/**
 * The role-scoped care-team summary of the governing revision for one proven
 * audience. `decision.tiers` decides every tiered field; `omitted` lists every
 * group the grant withholds (always the v1 groups, and academic_levels for a
 * caregiver), so clients render truthful locked rows. The result must pass
 * the contracts `roleScopedPlacementSummarySchema` before it is sent.
 */
export function projectCareTeamView(
  revision: CareTeamProjectionRevision,
  learner: CareTeamProjectionLearner,
  decision: CareTeamProjectionDecision,
  // The evaluation clock of the shared projector signature. The v1 care-team
  // DTO carries no clock-derived field (staleness is the 2.0 family
  // projector's), so nothing below reads it.
  now: Date,
  options: CareTeamProjectionOptions = {},
): RoleScopedPlacementSummary {
  if (!(CARE_TEAM_ROLES as readonly string[]).includes(decision.audience)) {
    throw new TypeError(`care-team projection requires a care-team audience, got ${decision.audience}`);
  }
  const role = decision.audience as CareTeamRole;
  const granted = (group: string) => decision.tiers[group] === true;
  const academicLevels = granted("academic_levels");

  const sections = placementsBySection(revision.academicPlacements);
  const states = areaStatesFor(revision, sections, options.onInvalidPersistedCoverage);
  const supports = instructionalSupports(revision, granted("clinical_supports"));
  const speech = parsedSpeech(revision);
  const sel = parsedSel(revision);

  const stateOf = (key: DiscoveryAreaKey): CoverageState => states[key];

  const academicArea = (key: "math" | "ela"): RoleScopedAreaSummary => {
    // The area's levels exist only when the AREA is evidenced (a counted
    // coverage state) and every section it rolls up has its own placement
    // row. For ELA that means reading AND writing: the roll-up counts only
    // when both subdomains do, so a reading-only learner shows ELA's honest
    // state (writing not started) and no level — reading's value is never
    // presented as ELA's, nor reused for writing.
    const evidenced: Array<Record<string, unknown>> = [];
    if (isCountedCoverageState(stateOf(key))) {
      const rows = (key === "math" ? ["math"] : ["ela.reading", "ela.writing"]).map((s) =>
        sections.get(s as SectionKey),
      );
      if (rows.every((row) => row !== undefined)) evidenced.push(...(rows as Array<Record<string, unknown>>));
    }
    const targets = unique(evidenced.map((p) => nonEmpty(p.targetGrade)).filter((t): t is string => t !== null));
    const starts = evidenced.map((p) => nonEmpty(p.currentInstructionalLevel)).filter((s): s is string => s !== null);
    return {
      key,
      // One class target only when every evidenced section names the same one.
      classTarget: academicLevels && targets.length === 1 ? targets[0] : null,
      instructionalStart: academicLevels ? lowestLevel(starts) : null,
      supports,
      evidence: {
        assessedAt: oldestIso(evidenced.map((p) => isoOrNull(p.lastUpdatedAt))),
        state: stateOf(key),
      },
    };
  };

  const areas: RoleScopedAreaSummary[] = DISCOVERY_AREA_KEYS.map((key) => {
    switch (key) {
      case "math":
      case "ela":
        return academicArea(key);
      case "speech":
        return {
          key,
          classTarget: null,
          instructionalStart: null,
          supports: unique(speech?.supports ?? []),
          evidence: { assessedAt: speech ? isoOrNull(speech.evidence.assessedAt) : null, state: stateOf(key) },
        };
      case "sel":
        return {
          key,
          classTarget: null,
          instructionalStart: null,
          supports: unique(sel?.supports ?? []),
          evidence: { assessedAt: sel ? isoOrNull(sel.observedAt) : null, state: stateOf(key) },
        };
    }
  });

  return {
    role,
    learnerLabel: careTeamLearnerLabel(learner.name),
    revisionId: revision.id,
    profileVersion: revision.profileVersion,
    approvedAt: isoOrNull(revision.reviewedAt ?? revision.effectiveAt ?? revision.createdAt),
    areas,
    communication: speech
      ? {
          dimensions: granted("communication_dimensions")
            ? speech.dimensions.map((d) => ({ key: d.key, level: d.level }))
            : [],
          accessMode: nonEmpty(speech.accessMode),
          measureId: nonEmpty(speech.measure.id),
        }
      : null,
    sel: sel
      ? { supports: unique(sel.supports), strengths: granted("sel_skills") ? unique(sel.strengths) : null }
      : null,
    readingDemand: academicLevels ? readingDemandOf(revision.accessProfile) : null,
    omitted: OMITTED_GROUPS.filter((group) => !granted(group)),
    authorization: { audience: role, fingerprint: decision.fingerprint },
  };
}
