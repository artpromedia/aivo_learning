/**
 * THE learner-profile projection module (four-area Discovery implementation
 * contract §3): every audience-specific wire built from the governing
 * learner_adaptive_profiles revision lives here, so the family view and the
 * care-team view can never derive areas, supports or dates two ways.
 *
 *   projectFamilyLearningProfile  GET …/profile/family-view     → FamilyLearningProfileViewV2_1
 *   projectCareTeamView           GET …/profile/care-team-view  → RoleScopedPlacementSummary
 *
 * Pure: no I/O, no clock beyond the `now` it is handed. Built by ALLOWLIST —
 * every field below is copied on purpose from the revision; nothing is
 * produced by deleting keys from a larger payload, so a column added to the
 * revision later can never leak onto either wire by default. The care-team
 * DTO has no field at all for guardian acknowledgement actors/notes, review
 * notes, field provenance, evidence ids, parent-reported context or
 * independent-vs-supported levels. The family view (the guardian's own
 * surface) carries the 1.0 fields it always carried; θ, SE, measurement
 * lineage and contributor identities have no field on it, and no 2.0 field
 * carries an evidence id. The 1.0 `contradictions` passthrough is the one
 * exception, kept as 1.0 served it until 1.0 is retired: the synthesizer's
 * positions with their evidence ids and raw values (contract §9 P03-F5).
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
 *
 * Placement areas (family view 2.1, BK-F3): one row per reported SUBJECT,
 * built by the contracts' `derivePlacementAreas` over the SAME Discovery
 * coverage and placements this view carries, plus the served bank's
 * placement subjects the route hands in. They sit beside the four areas and
 * never become a fifth one.
 */
import {
  CARE_TEAM_ROLES,
  DISCOVERY_AREA_KEYS,
  FAMILY_VIEW_VERSION_2_1,
  OMITTED_GROUPS,
  OPERATIONAL_GRADE_BANDS,
  PLACEMENT_AREAS_VERSION,
  SEL_SKILL_KEYS,
  derivePlacementAreas,
  discoveryAreaForSubject,
  isCountedCoverageState,
  legacyInferredCoverage,
  resolvePlacementPrecisionDisplay,
  type CareTeamRole,
  type CommunicationProfile,
  type CoverageState,
  type DiscoveryAreaKey,
  type DiscoveryBundleCoverage,
  type EvidenceSufficiencyLevel,
  type FamilyAcademicPlacementV2,
  type FamilyLearningProfileViewV2_1,
  type FamilyPlacementSource,
  type FamilyViewAudience,
  type GuardianReviewStatus,
  type MeasurementClaim,
  type PlacementAreaBank,
  type PlacementAreas,
  type ProfessionalReviewStatus,
  type ReportedCommunication,
  type RoleScopedAreaSummary,
  type RoleScopedPlacementSummary,
  type SelProfile,
  type SelSetting,
  type SelSkill,
  type SelSource,
  type SelSourceRole,
  type SubjectMeasurement,
  type SupportPromptType,
} from "@aivo/aivo-intelligence-contracts";
import {
  communicationProfileSchema,
  discoveryBundleCoverageSchema,
  reportedCommunicationSchema,
  selProfileSchema,
  subjectMeasurementSchema,
} from "@aivo/aivo-intelligence-contracts/schema";
import { BASELINE_EVIDENCE_MAX_AGE_DAYS } from "@aivo/scoring";
import { measuredInLanguageOf } from "./measured-in-language.js";
import {
  DISCOVERY_COVERAGE_BLUEPRINT_V1,
  DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH,
  coverageItemsNeeded,
} from "./discovery-coverage-blueprint.js";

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
  /** Why the revision was written; a `baseline` row measured its own placements. */
  revisionReason?: string;
  /** Measurement provenance (0296). NULL on legacy rows — unknown, never inferred. */
  assessedAt?: Date | string | null;
  assessmentStartedAt?: Date | string | null;
  sourceBaselineSessionId?: string | null;
  measuredFromRevisionId?: string | null;
}

/**
 * The revision whose baseline MEASURED the governing placements: the
 * governing row itself when it is a baseline, else the row its
 * `measured_from_revision_id` names (loaded tenant-scoped by the routes —
 * lib/measured-from-revision.ts).
 */
export interface FamilyMeasurementRevision {
  id: string;
  assessedAt?: Date | string | null;
  assessmentStartedAt?: Date | string | null;
  sourceBaselineSessionId?: string | null;
  discoveryCoverage?: unknown;
}

/**
 * THE measuring revision both projectors read measurement dates and coverage
 * from: the governing baseline itself, or the measured-from row of a
 * synthesis / recommendation revision. Without that row only the governing
 * revision's own measurement columns count (a writer copies them, and a
 * synthesis, recommendation or acknowledgement never refreshes them): NULL
 * there is unknown — never the review or creation date.
 */
export function measuringRevisionOf(
  revision: CareTeamProjectionRevision,
  measuredFrom: FamilyMeasurementRevision | null | undefined,
): FamilyMeasurementRevision {
  return revision.revisionReason === "baseline" ? revision : (measuredFrom ?? revision);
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
  /**
   * Called when a stored profile section that is present fails its strict
   * contracts schema (the measured Speech or SEL section, or the family
   * view's adult-reported communication). The section is then not shown —
   * reported through this hook (the route logs it), never a silent null.
   */
  onInvalidProfileSection?: (section: ProfileSectionKey, issues: ProjectionIssue[]) => void;
  /**
   * The governing revision's measured-from row (the route loads it
   * tenant-scoped with `loadMeasuredFromRevision`); null / absent when the
   * governing revision is a baseline, names none, or the row was not found.
   */
  measuredFrom?: FamilyMeasurementRevision | null;
}

/** The stored profile sections a projector validates before showing. */
export type ProfileSectionKey = "speechProfile" | "selProfile" | "reportedCommunication";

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
const NON_CLINICAL_ACCOMMODATION_SOURCES: ReadonlySet<string> = new Set([
  "parent",
  "teacher",
  "baseline",
  "system",
  // A platform recommendation a guardian approved (recommendation-svc apply).
  "parent_approved_recommendation",
]);

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function nonEmpty(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function unique(values: Iterable<string>): string[] {
  return [...new Set(values)];
}

/**
 * The revision's placement rows by subject key. `all` is not a subject: a
 * legacy recommendation_effect revision stored a subject-less instructional
 * override under that key (it now lives in `accessProfile.instructionalOverride`,
 * contract §9 P03-W5), so it is never a placement row on either wire.
 */
function subjectPlacements(academicPlacements: unknown): Record<string, unknown> {
  const { all: _subjectLessOverride, ...placements } = record(academicPlacements);
  return placements;
}

/** Instructional supports for the academic areas, split by the tier each needs. */
function instructionalSupports(revision: CareTeamProjectionRevision, clinical: boolean): string[] {
  const access = record(revision.accessProfile);
  const out: string[] = ACCESS_SUPPORT_KEYS.filter(([, applies]) => applies(access)).map(([key]) => key);
  const entries = Array.isArray(revision.accommodations) ? revision.accommodations : [];
  for (const raw of entries) {
    const entry = record(raw);
    // Canonical `accommodation`; a pre-D-D recommendation row carries the
    // legacy `token` instead (revisions are append-only, never rewritten).
    const text = nonEmpty(entry.accommodation) ?? nonEmpty(entry.token);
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
  const placements = subjectPlacements(academicPlacements);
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
 * THE persisted Discovery coverage both projectors read: the governing
 * revision's own when it carries one, else its measuring revision's (the
 * baseline a synthesis / recommendation row carries the placements of). A
 * value that is present but fails the schema is reported through
 * `onInvalid` and yields null, so the caller's legacy rule decides — never a
 * silent substitute.
 */
function persistedCoverageOf(
  revision: CareTeamProjectionRevision,
  measuring: FamilyMeasurementRevision,
  onInvalid: CareTeamProjectionOptions["onInvalidPersistedCoverage"],
): DiscoveryBundleCoverage | null {
  const value = revision.discoveryCoverage ?? measuring.discoveryCoverage ?? null;
  if (value === null) return null;
  const persisted = discoveryBundleCoverageSchema.safeParse(value);
  if (persisted.success) return persisted.data as DiscoveryBundleCoverage;
  onInvalid?.(persisted.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })));
  return null;
}

/**
 * Every area's evidence state: the persisted bundle coverage when valid (the
 * schema guarantees exactly the four areas in order), else the legacy rule.
 */
function areaStatesFor(
  revision: CareTeamProjectionRevision,
  measuring: FamilyMeasurementRevision,
  sections: ReadonlyMap<SectionKey, unknown>,
  onInvalid: CareTeamProjectionOptions["onInvalidPersistedCoverage"],
): AreaStates {
  const persisted = persistedCoverageOf(revision, measuring, onInvalid);
  if (persisted) return Object.fromEntries(persisted.areas.map((a) => [a.key, a.state])) as unknown as AreaStates;
  return legacyAreaStates(sections);
}

/**
 * THE evidence date of one academic placement, for both projectors:
 * `assessedAt` is its recorded measurement date — its own (a carried-forward
 * placement keeps ITS OWN), else the measuring revision's for a placement
 * that measurement produced; null when nothing is recorded (unknown, never
 * inferred). `anchor` is the date its evidence ages from: `assessedAt`, else
 * (a legacy placement) its own lastUpdatedAt. The family view shows
 * `assessedAt` and ages staleness from `anchor`; the care-team DTO's area
 * evidence date is the `anchor`.
 */
function placementEvidenceDate(
  placement: Record<string, unknown>,
  measuredAt: string | null,
): { assessedAt: string | null; anchor: string | null } {
  const assessedAt =
    isoOrNull(placement.assessedAt) ?? (placement.source === "carried_forward" ? null : measuredAt);
  return { assessedAt, anchor: assessedAt ?? isoOrNull(placement.lastUpdatedAt) };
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

/**
 * A stored section through its strict contracts schema: absent (undefined /
 * NULL — no producer wrote one) is null; present but invalid is reported
 * (paths and codes) and not shown — a drifted section is never a silent null.
 */
function parsedSection<T>(
  section: ProfileSectionKey,
  value: unknown,
  schema: { safeParse(v: unknown): SchemaResult },
  onInvalid: CareTeamProjectionOptions["onInvalidProfileSection"],
): T | null {
  if (value === undefined || value === null) return null;
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data as T;
  onInvalid?.(section, issuesOf(parsed.error));
  return null;
}

/** The shape of a contracts schema's safeParse result this module reads. */
type SchemaResult =
  | { success: true; data: unknown }
  | { success: false; error: { issues: Array<{ path: Array<string | number>; code: string }> } };

function parsedSpeech(
  revision: CareTeamProjectionRevision,
  onInvalid: CareTeamProjectionOptions["onInvalidProfileSection"],
): CommunicationProfile | null {
  return parsedSection("speechProfile", revision.speechProfile, communicationProfileSchema, onInvalid);
}

function parsedSel(
  revision: CareTeamProjectionRevision,
  onInvalid: CareTeamProjectionOptions["onInvalidProfileSection"],
): SelProfile | null {
  return parsedSection("selProfile", revision.selProfile, selProfileSchema, onInvalid);
}

/**
 * First whitespace token of the learner's name — a first name, never the full
 * name; the neutral fallback when there is none (a blank name).
 */
export function careTeamLearnerLabel(name: string | null | undefined): string {
  const first = typeof name === "string" ? name.trim().split(/\s+/)[0] : "";
  return first && first.length > 0 ? first : CARE_TEAM_LEARNER_LABEL_FALLBACK;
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
  // The same measuring revision, coverage and evidence dates the family view
  // reads (measuringRevisionOf / persistedCoverageOf / placementEvidenceDate).
  const measuring = measuringRevisionOf(revision, options.measuredFrom);
  const measuredAt = isoOrNull(measuring.assessedAt);
  const states = areaStatesFor(revision, measuring, sections, options.onInvalidPersistedCoverage);
  const supports = instructionalSupports(revision, granted("clinical_supports"));
  const speech = parsedSpeech(revision, options.onInvalidProfileSection);
  const sel = parsedSel(revision, options.onInvalidProfileSection);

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
        assessedAt: oldestIso(evidenced.map((p) => placementEvidenceDate(p, measuredAt).anchor)),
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
    // No v1 source may fill it: the only governed reading-demand value on a
    // revision, `accessProfile.readingAccessLevel`, IS the reading
    // placement's independent level (adaptive-profile-writer), which the
    // `independent_vs_supported` group withholds from every care-team role
    // in v1 — sending it would contradict `omitted`. P04's resolved
    // reading-demand band fills this field (contract §9 Q17).
    readingDemand: null,
    omitted: OMITTED_GROUPS.filter((group) => !granted(group)),
    authorization: { audience: role, fingerprint: decision.fingerprint },
  };
}

/* ======================= Family view 2.0 projector ====================== */
//
// family-learning-profile/2.0 (contract §2.4): every 1.0 field keeps its name
// and type; the additive fields come from what the revision RECORDS, never
// from a guess:
//   - a placement's `precision` is its persisted measurement record's claim
//     (`placement.measurement`, contracts SubjectMeasurement — θ, SE and
//     lineage stay on the server: only the claim, counts, sufficiency level
//     and supported-condition keys are copied). A placement written before
//     that record existed — a WS5 1.0 precision record, or a legacy row with
//     none — is `legacy_uncalibrated` carrying its stored independent level
//     (or `unmeasured`), never a band: the stored 1.0 label is capped at
//     enrollment, so it is never a claim's label;
//   - counts are recorded counts: a placement with no measurement record
//     carries zeros (its claim says why) — the rule the contracts' legacy
//     coverage uses for item counts — never a volume inferred from the
//     deprecated confidence ramp;
//   - staleness is decided HERE from BASELINE_EVIDENCE_MAX_AGE_DAYS (never on
//     a client), anchored on the evidence date; a legacy placement with no
//     recorded evidence date is anchored on its own lastUpdatedAt while its
//     `assessedAt` stays null (unknown — never inferred);
//   - the Speech section is the governed MEASURED section only (null until
//     its producer lands, contract §8 0300); the 1.0 adult-reported
//     communication shape moves to `reportedCommunication`;
//   - the SEL section is built from the approved revision's ADULT synthesis
//     facts only (strengths, regulation supports) with source roles,
//     settings and dates — never a contributor id or name, never a number;
//     conflicting adult reports are kept side by side;
//   - Discovery coverage is the persisted bundle coverage when valid, else
//     THE contracts legacy rule; always exactly four areas.

/** Revision columns the family projection reads (a learner_adaptive_profiles row). */
export interface FamilyProjectionRevision extends CareTeamProjectionRevision {
  revisionReason: string;
  enrolledGrade: string | null;
  targetCurriculumGrade: string | null;
  curriculumFramework: string | null;
  assessmentMethod?: string | null;
  calibrationVersion?: string | null;
  prerequisiteGaps: unknown;
  evidenceProvenance: unknown;
  fieldProvenance: unknown;
  synthesisProfile: unknown;
  reviewStatus: string;
  reviewedBy: string | null;
  guardianReviewStatus: string | null;
}

/** One assessment_bundle_snapshots.contributorSummary entry — only its role and date are ever read. */
export interface FamilyBundleContributor {
  role?: unknown;
  completedAt?: unknown;
}

export interface FamilyLearningProfileInput {
  /** The governing revision (selectGoverningRevision). */
  revision: FamilyProjectionRevision;
  /**
   * The measured-from row when the governing revision is not a baseline and
   * names one; `null` when it names none or the row was not found (only the
   * governing row's own measurement columns then count — never its review
   * or creation dates).
   */
  measuredFrom: FamilyMeasurementRevision | null;
  learner: { id: string; gradeLevel: string | null };
  /** Newest guardian acknowledgement of the governing revision. */
  acknowledgement: {
    decision: string;
    actorUserId: string;
    actorRole: string;
    note: string | null;
    createdAt: Date | string;
  } | null;
  /** selectNewerRevisionContext (its own queries, never a bounded window). */
  newerRevisions: {
    newestPending: { id: string; profileVersion: number; createdAt: Date | string } | null;
    newerNonGoverningCount: number;
  };
  /** contributorSummary of the governing revision's bundle snapshot (synthesis rows); null when none. */
  bundleContributors: readonly FamilyBundleContributor[] | null;
  authorization: { audience: string; fingerprint: string };
  now: Date;
  /**
   * The bank the baseline serves now and the subjects it holds placement
   * items for (services/placement-area-bank.ts). Null / absent: the area set
   * is unknown, so only the Discovery subjects and placed subjects are
   * reported — a bank-only subject is never invented.
   */
  servedPlacementBank?: (PlacementAreaBank & { subjects: readonly string[] }) | null;
}

export interface FamilyProjectionOptions extends Omit<CareTeamProjectionOptions, "measuredFrom"> {
  /**
   * Called when a placement carries a measurement record that fails the
   * contracts schema or names another subject. The placement then projects
   * as a row without a record — reported, never silently substituted.
   */
  onInvalidMeasurementRecord?: (subjectKey: string, issues: ProjectionIssue[]) => void;
}

/**
 * Professional review status for the family view. Baseline revisions are
 * system-valid without a professional signature (ordinary B2C instruction
 * never dead-ends waiting for a district administrator); synthesized or
 * governed revisions surface the real review state.
 */
export function professionalReviewStatusFor(row: {
  reviewStatus: string;
  revisionReason: string;
  reviewedBy: string | null;
}): ProfessionalReviewStatus {
  if (row.reviewStatus === "pending_review") return "pending";
  if (row.reviewStatus === "superseded") return "superseded";
  if (row.reviewStatus === "rejected") return "rejected";
  // approved: distinguish an actual human professional decision from the
  // baseline default (review_status defaults 'approved' with no reviewer).
  if (row.revisionReason === "baseline" && !row.reviewedBy) return "not_required";
  return "approved";
}

/** Field-level provenance summarized for the family audience — counts and
 *  roles, never raw evidence ids or contributor identities. */
export function summarizeFieldProvenance(
  fieldProvenance: unknown,
): Record<string, { evidenceCount: number; sourceRoles: string[]; contradiction: boolean }> {
  const out: Record<string, { evidenceCount: number; sourceRoles: string[]; contradiction: boolean }> = {};
  for (const [field, raw] of Object.entries(record(fieldProvenance))) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const p = raw as Record<string, unknown>;
    out[field] = {
      evidenceCount: Array.isArray(p.evidenceIds) ? p.evidenceIds.length : 0,
      sourceRoles: strings(p.sourceRoles),
      // The synthesizer records a published contradiction as "range_published"
      // (FieldProvenance.contradiction is "none" | "range_published").
      contradiction: p.contradiction === true || p.contradiction === "range_published",
    };
  }
  return out;
}

/* ------------------------------ Placements ----------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Supported-retest prompt → UI condition catalog key (copy lives in the
 * clients' i18n catalogs). The contract (§2.2 SupportedEvidence) makes the
 * projector the mapper.
 */
export const SUPPORT_PROMPT_CONDITION_KEYS: Readonly<Record<SupportPromptType, string>> = {
  hint: "hint_given",
  visual_model: "visual_model_shown",
  worked_example: "worked_example_shown",
};

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function nonEmptyStrings(value: unknown): string[] {
  return unique(strings(value).map((v) => v.trim()).filter((v) => v.length > 0));
}

function issuesOf(error: { issues: Array<{ path: Array<string | number>; code: string }> }): ProjectionIssue[] {
  return error.issues.map((i) => ({ path: i.path.join("."), code: i.code }));
}

function claimShape(kind: MeasurementClaim["kind"], reason: string): MeasurementClaim {
  return {
    kind,
    value: null,
    lower: null,
    upper: null,
    resolution: null,
    unit: null,
    bandLabel: null,
    storedPolicyLevel: null,
    reason,
    artifact: null,
  };
}

/**
 * The persisted measurement record of one placement, or null. A record must
 * pass the contracts schema AND be this subject's own (a record never lends
 * its evidence to another subject); anything else is reported and ignored.
 */
function measurementRecordOf(
  subjectKey: string,
  placement: Record<string, unknown>,
  onInvalid: FamilyProjectionOptions["onInvalidMeasurementRecord"],
): SubjectMeasurement | null {
  if (placement.measurement === undefined || placement.measurement === null) return null;
  const parsed = subjectMeasurementSchema.safeParse(placement.measurement);
  if (!parsed.success) {
    onInvalid?.(subjectKey, issuesOf(parsed.error));
    return null;
  }
  if (parsed.data.subjectKey !== subjectKey) {
    onInvalid?.(subjectKey, [{ path: "subjectKey", code: "subject_mismatch" }]);
    return null;
  }
  return parsed.data as SubjectMeasurement;
}

/**
 * The 2.0 claim of a placement that carries no measurement record.
 *
 * Only the measurement record carries a claim (contract §5.4: never clamped
 * to enrollment). A WS5 1.0 precision record stores the 1.0 band label,
 * which `operationalPolicyBand` CAPS at the enrolled band and closes on the
 * sides the policy cannot see past — a 1.0 display field only (§9 P02-K2),
 * never a claim's label: as a `policy_band` claim it would say "2-3" of an
 * enrolled grade-3 learner measured far above grade. The uncapped label
 * cannot be rebuilt without θ and the bound flags, so a record-less row
 * states what it stores — its policy level, uncalibrated — exactly as a
 * legacy row does. Its 1.0 `bandLabel` field is unchanged. A 1.0 "point"
 * carries no artifact reference that could satisfy the point rule either.
 */
function claimWithoutRecord(placement: Record<string, unknown>, legacy: boolean): MeasurementClaim {
  // A WS5 row with no band label resolved nothing: no evidence.
  if (!legacy && stringOrNull(placement.bandLabel) === null) return claimShape("unmeasured", "no_evidence");
  // The stored level, as stored, uncalibrated — never a band (the old legacy
  // fallback centred one on the ENROLLED grade; the WS5 label is capped at it).
  const stored = stringOrNull(placement.currentIndependentLevel);
  return stored
    ? { ...claimShape("legacy_uncalibrated", "legacy_revision"), storedPolicyLevel: stored }
    : claimShape("unmeasured", "legacy_revision");
}

function placementSource(placement: Record<string, unknown>, legacy: boolean): FamilyPlacementSource {
  if (placement.source === "carried_forward") return "carried_forward";
  if (placement.source === "parent_approved_recommendation") return "recommendation";
  return legacy ? "legacy" : "baseline";
}

function placementEvidence(args: {
  placement: Record<string, unknown>;
  claim: MeasurementClaim;
  measuredAt: string | null;
  sufficiency: EvidenceSufficiencyLevel;
  now: Date;
}): FamilyAcademicPlacementV2["evidence"] {
  // THE evidence date the care-team view reports too (placementEvidenceDate).
  const dates = placementEvidenceDate(args.placement, args.measuredAt);
  const assessedAt = dates.assessedAt;
  // Staleness qualifies evidence that exists: an unmeasured placement is never "stale".
  const anchor = args.claim.kind === "unmeasured" ? null : dates.anchor;
  let staleSince: string | null = null;
  if (anchor !== null) {
    const since = Date.parse(anchor) + BASELINE_EVIDENCE_MAX_AGE_DAYS * DAY_MS;
    if (args.now.getTime() >= since) staleSince = new Date(since).toISOString();
  }
  return { assessedAt, stale: staleSince !== null, staleSince, sufficiency: args.sufficiency };
}

function projectFamilyPlacement(
  subjectKey: string,
  raw: unknown,
  ctx: { measuredAt: string | null; now: Date; onInvalid: FamilyProjectionOptions["onInvalidMeasurementRecord"] },
): FamilyAcademicPlacementV2 {
  const placement = record(raw);
  // Legacy placements (written before the calibration fields existed) have no
  // precision record at all.
  const legacy = !placement.calibration;
  const measurement = measurementRecordOf(subjectKey, placement, ctx.onInvalid);
  const claim = measurement ? measurement.claim : claimWithoutRecord(placement, legacy);
  const artifact = claim.artifact
    ? {
        artifactId: claim.artifact.artifactId,
        scope: claim.artifact.scope,
        ...(claim.artifact.approvedAt ? { approvedAt: claim.artifact.approvedAt } : {}),
      }
    : null;
  // 1.0 readers print a point from calibration/exactGradeEquivalent: they may
  // show one only where THE point rule shows one.
  const point =
    placement.calibration === "point" &&
    resolvePlacementPrecisionDisplay({ precision: claim, calibrationArtifact: artifact }).kind === "point";
  const assignment = discoveryAreaForSubject(subjectKey);
  // Academic areas only: an academic `speech` / `social` placement is never a Speech/SEL result.
  const area = assignment?.area === "math" || assignment?.area === "ela" ? assignment.area : null;
  const source = placementSource(placement, legacy);
  // No record: the contracts' legacy rule reads an existing placement as
  // provisional evidence (legacyInferredCoverage) — the same level here.
  const sufficiency: EvidenceSufficiencyLevel = measurement
    ? measurement.sufficiency.level
    : claim.kind === "unmeasured"
      ? "not_assessed"
      : "provisional";
  const supported = measurement && measurement.supportedEvidence.attempted > 0 ? measurement.supportedEvidence : null;
  return {
    subjectKey,
    targetGrade: stringOrNull(placement.targetGrade),
    currentIndependentLevel: stringOrNull(placement.currentIndependentLevel),
    currentSupportedLevel: stringOrNull(placement.currentSupportedLevel),
    currentInstructionalLevel: stringOrNull(placement.currentInstructionalLevel),
    // @deprecated item-count ramp: kept as stored on rows that predate the
    // measurement record, null on every row that carries one.
    confidence:
      !measurement && typeof placement.confidence === "number" && placement.confidence >= 0 && placement.confidence <= 1
        ? placement.confidence
        : null,
    evidenceSources: strings(placement.evidenceSources),
    calibration: point ? "point" : "band",
    bandLabel: legacy ? null : stringOrNull(placement.bandLabel),
    exactGradeEquivalent: point ? stringOrNull(placement.exactGradeEquivalent) : null,
    precisionReason: legacy ? "legacy_revision" : stringOrNull(placement.precisionReason),
    lastUpdatedAt: stringOrNull(placement.lastUpdatedAt),
    precision: claim,
    estimate: measurement
      ? {
          independentCount: measurement.independentCount,
          supportedCount: measurement.supportedCount,
          evidenceCount: measurement.independentCount + measurement.supportedCount,
        }
      : { independentCount: 0, supportedCount: 0, evidenceCount: 0 },
    calibrationArtifact: artifact,
    evidence: placementEvidence({ placement, claim, measuredAt: ctx.measuredAt, sufficiency, now: ctx.now }),
    supportedEvidence: supported
      ? {
          conditionKeys: unique([
            ...supported.promptTypes.map((t) => SUPPORT_PROMPT_CONDITION_KEYS[t]),
            ...supported.conditionKeys,
          ]),
        }
      : null,
    baselineArea: area,
    // The umbrella `ela` key is the historical READING key (contracts legacy rule).
    ...(area === "ela" ? { subdomain: assignment?.subdomain ?? "reading" } : {}),
    source,
    baselineScope: area !== null ? "in_blueprint" : "out_of_blueprint",
    // K-T4: the language the placement was measured in, so the report can
    // say so — the record's, English for a pre-K-T4 measurement, null when
    // nothing was measured.
    measuredInLanguage: claim.kind === "unmeasured" ? null : measuredInLanguageOf(measurement, true),
  };
}

/* ------------------------------- Discovery ------------------------------ */

/**
 * The bundle's four-area coverage: the persisted value when the governing
 * (or measuring) revision carries a valid one; else THE contracts legacy
 * rule over the governing placement keys, judged against the v1 blueprint's
 * minimums. An invalid persisted value is reported through `onInvalid`
 * before the legacy rule decides. A legacy row records no bundle, so its
 * identity is the revision's (`legacy:<revisionId>`) unless a baseline
 * session is recorded, and its `evaluatedAt` is the governing revision's
 * creation instant — the placement set the rule judges was fixed then, so
 * the same revision serves the same coverage on every read (never the
 * request clock).
 */
function familyDiscovery(
  revision: FamilyProjectionRevision,
  measurement: FamilyMeasurementRevision,
  onInvalid: CareTeamProjectionOptions["onInvalidPersistedCoverage"],
): DiscoveryBundleCoverage {
  // THE persisted coverage the care-team view reads too (persistedCoverageOf).
  const persisted = persistedCoverageOf(revision, measurement, onInvalid);
  if (persisted) return persisted;
  const keys = Object.keys(subjectPlacements(revision.academicPlacements));
  const measuredAny = keys.some((k) => {
    const a = discoveryAreaForSubject(k);
    return a?.area === "math" || a?.area === "ela";
  });
  return legacyInferredCoverage(keys, {
    bundleId: stringOrNull(measurement.sourceBaselineSessionId) ?? `legacy:${measurement.id}`,
    coverageBlueprintVersion: DISCOVERY_COVERAGE_BLUEPRINT_V1.version,
    coverageBlueprintHash: DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH,
    // A revision holding any academic placement was written by a finished run.
    status: measuredAny ? "complete" : "not_started",
    resumable: false,
    breaksTaken: 0,
    evaluatedAt: isoOrThrow(revision.createdAt),
    itemsNeeded: coverageItemsNeeded(DISCOVERY_COVERAGE_BLUEPRINT_V1),
  });
}

/* ---------------------------- Placement areas --------------------------- */

/**
 * The 2.1 placement areas: THE contracts rule over this view's own Discovery
 * coverage and projected placements, with the served bank's subjects. The
 * Discovery subjects read the very coverage the view carries, so the two can
 * never disagree (the 2.1 schema checks it too).
 */
function familyPlacementAreas(
  discovery: DiscoveryBundleCoverage,
  placements: readonly FamilyAcademicPlacementV2[],
  bank: FamilyLearningProfileInput["servedPlacementBank"],
): PlacementAreas {
  return {
    version: PLACEMENT_AREAS_VERSION,
    servedBank: bank ? { bankId: bank.bankId, bankVersion: bank.bankVersion } : null,
    areas: derivePlacementAreas({
      discoveryAreas: discovery.areas,
      placements,
      bankSubjects: bank ? bank.subjects : null,
    }),
  };
}

/* ---------------------------------- SEL --------------------------------- */

type AdultSelRole = Exclude<SelSourceRole, "learner">;

/** Contributor role → SEL source role. The learner, official records and the system are not adult observers. */
const SEL_ADULT_ROLE: Readonly<Record<string, AdultSelRole>> = {
  parent: "caregiver",
  caregiver: "caregiver",
  teacher: "teacher",
  therapist: "therapist",
};

/** Setting words the evidence ledger records → SEL setting. Unknown words map to nothing. */
const SEL_SETTING_WORDS: Readonly<Record<string, SelSetting>> = {
  home: "home",
  classroom: "class",
  class: "class",
  school: "class",
  therapy: "clinic",
  clinic: "clinic",
};

/** The setting each adult role's evidence is recorded in by default (evidence-extractor). */
const SEL_ROLE_SETTING: Readonly<Record<AdultSelRole, SelSetting>> = {
  caregiver: "home",
  teacher: "class",
  therapist: "clinic",
};

/** Recorded settings (the ledger joins several with "; ") → SEL settings. */
function selSettingsOf(values: unknown): Set<SelSetting> {
  const out = new Set<SelSetting>();
  for (const value of strings(values)) {
    for (const word of value.split(";")) {
      const setting = SEL_SETTING_WORDS[word.trim().toLowerCase()];
      if (setting) out.add(setting);
    }
  }
  return out;
}

function latestIso(values: Array<string | null>): string | null {
  const dated = values.filter((v): v is string => v !== null);
  if (dated.length === 0) return null;
  return dated.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b));
}

/** A bare number (or percentage) is a score, never a description. */
const BARE_NUMBER_RE = /^\s*[-+]?\d+(?:\.\d+)?\s*%?\s*$/;

/**
 * Sources of one synthesized field: each adult role its provenance records,
 * in that role's recorded setting when the provenance records it, dated by
 * the latest completion of that role's contributions in the bundle snapshot.
 * A role with no recorded setting or no dated contribution is not a source —
 * nothing is invented to fill it. The provenance records roles and settings
 * as two sets per FIELD (profile-synthesizer `sourceRoles` / `settings`), not
 * per evidence item, so the match is by field: a role counts when its ledger
 * setting is among the field's recorded settings (contract §9 P03-F5).
 */
function selSourcesOf(provenance: unknown, observedAtByRole: ReadonlyMap<AdultSelRole, string>): SelSource[] {
  const p = record(provenance);
  const settings = selSettingsOf(p.settings);
  const out: SelSource[] = [];
  for (const raw of strings(p.sourceRoles)) {
    const role = SEL_ADULT_ROLE[raw];
    if (!role) continue;
    const setting = SEL_ROLE_SETTING[role];
    const observedAt = observedAtByRole.get(role);
    if (!settings.has(setting) || !observedAt) continue;
    if (!out.some((s) => s.role === role && s.setting === setting)) out.push({ role, setting, observedAt });
  }
  return out;
}

/** Retained regulation contradictions as conflict entries — every side kept, never averaged. */
function regulationConflict(contradictions: unknown): SelSkill["conflict"] | undefined {
  const entries: NonNullable<SelSkill["conflict"]>["entries"] = [];
  for (const raw of Array.isArray(contradictions) ? contradictions : []) {
    const contradiction = record(raw);
    if (contradiction.domain !== "regulation") continue;
    for (const rawPosition of Array.isArray(contradiction.positions) ? contradiction.positions : []) {
      const position = record(rawPosition);
      const role = SEL_ADULT_ROLE[String(position.sourceRole)];
      const settings = [...selSettingsOf([position.setting])];
      const description = typeof position.value === "string" ? position.value.trim() : "";
      if (!role || settings.length !== 1 || description.length === 0 || BARE_NUMBER_RE.test(description)) continue;
      entries.push({ role, setting: settings[0], description });
    }
  }
  return entries.length >= 2 ? { entries } : undefined;
}

/**
 * The SEL section from the approved revision's ADULT synthesis facts. Null
 * when the revision records no adult SEL fact, or none can be dated from the
 * bundle snapshot (the facts then stay on the 1.0 `strengths` /
 * `regulationSupports` fields only).
 */
function familySelProfile(
  revision: FamilyProjectionRevision,
  contributors: readonly FamilyBundleContributor[] | null,
): SelProfile | null {
  const synthesis = record(revision.synthesisProfile);
  const provenance = record(revision.fieldProvenance);
  const strengths = nonEmptyStrings(synthesis.strengths);
  const supports = nonEmptyStrings(synthesis.regulationSupports);
  if (strengths.length === 0 && supports.length === 0) return null;

  // Roles and completion dates only — contributor ids are never read.
  const observedAtByRole = new Map<AdultSelRole, string>();
  for (const contributor of contributors ?? []) {
    const role = SEL_ADULT_ROLE[String(contributor.role)];
    const at = isoOrNull(contributor.completedAt);
    if (!role || !at) continue;
    const latest = latestIso([observedAtByRole.get(role) ?? null, at]);
    if (latest) observedAtByRole.set(role, latest);
  }

  // Each fact list is shown only when an adult source backs THAT list: a
  // strength recorded only by the learner, official records or the system
  // never rides into the section on the regulation supports' adult sources.
  const strengthSources = strengths.length > 0 ? selSourcesOf(provenance["synthesisProfile.strengths"], observedAtByRole) : [];
  const regulationSources =
    supports.length > 0 ? selSourcesOf(provenance["synthesisProfile.regulationSupports"], observedAtByRole) : [];
  const observedAt = latestIso([...strengthSources, ...regulationSources].map((s) => s.observedAt));
  if (observedAt === null) return null;
  const adultStrengths = strengthSources.length > 0 ? strengths : [];
  const adultSupports = regulationSources.length > 0 ? supports : [];

  const conflict = regulationSources.length > 0 ? regulationConflict(synthesis.contradictions) : undefined;
  // Adult regulation supports evidence the regulation skill. Nothing is
  // interpreted into a description, and the other skills say "not yet
  // described" rather than borrowing another skill's evidence.
  const skills: SelSkill[] = SEL_SKILL_KEYS.map((key) => ({
    key,
    description: null,
    sources: key === "regulation" ? regulationSources : [],
    ...(key === "regulation" && conflict ? { conflict } : {}),
  }));
  return { strengths: adultStrengths, skills, supports: adultSupports, observedAt };
}

/* ------------------------------- Projector ------------------------------ */

function isoOrThrow(value: Date | string): string {
  const iso = isoOrNull(value) ?? (typeof value === "string" ? isoOrNull(new Date(value)) : null);
  if (iso === null) throw new TypeError("family projection: a required instant is not a valid date");
  return iso;
}

/**
 * The guardian's family-learning-profile/2.1 view of the governing revision:
 * the 2.0 view (every field unchanged) plus `placementAreas`. The result must
 * pass the contracts `familyLearningProfileViewV2_1Schema` before it is sent
 * (the route validates it, then serializes it through a closed response
 * schema).
 */
export function projectFamilyLearningProfile(
  input: FamilyLearningProfileInput,
  options: FamilyProjectionOptions = {},
): FamilyLearningProfileViewV2_1 {
  const { revision, learner, now } = input;
  const synthesis = record(revision.synthesisProfile);
  // Measurement dates and coverage come from the revision that MEASURED the
  // placements (measuringRevisionOf — the care-team view resolves the same).
  const measurement = measuringRevisionOf(revision, input.measuredFrom);
  const measuredAt = isoOrNull(measurement.assessedAt);
  const startedAt = isoOrNull(measurement.assessmentStartedAt);

  const academicPlacements = Object.entries(subjectPlacements(revision.academicPlacements)).map(([key, raw]) =>
    projectFamilyPlacement(key, raw, { measuredAt, now, onInvalid: options.onInvalidMeasurementRecord }),
  );

  const discovery = familyDiscovery(revision, measurement, options.onInvalidPersistedCoverage);
  const onInvalidSection = options.onInvalidProfileSection;
  const pending = input.newerRevisions.newestPending;
  const ack = input.acknowledgement;
  const createdAt = isoOrThrow(revision.createdAt);

  return {
    familyViewVersion: FAMILY_VIEW_VERSION_2_1,
    learnerId: learner.id,
    revisionId: revision.id,
    profileVersion: revision.profileVersion,
    revisionReason: revision.revisionReason,
    /** Exact enrolled grade as entered — separate from the band. */
    exactEnrolledGrade: learner.gradeLevel ?? null,
    normalizedAssessmentBand: revision.enrolledGrade ?? null,
    targetCurriculumGrade: revision.targetCurriculumGrade ?? null,
    curriculumFramework: revision.curriculumFramework ?? null,
    assessmentMethod: revision.assessmentMethod ?? null,
    calibrationVersion: revision.calibrationVersion ?? null,
    academicPlacements,
    accessProfile: record(revision.accessProfile),
    accommodations: Array.isArray(revision.accommodations) ? revision.accommodations : [],
    prerequisiteGaps: Array.isArray(revision.prerequisiteGaps) ? revision.prerequisiteGaps : [],
    communicationProfile: parsedSpeech(revision, onInvalidSection),
    reportedCommunication: parsedSection<ReportedCommunication>(
      "reportedCommunication",
      synthesis.communicationProfile,
      reportedCommunicationSchema,
      onInvalidSection,
    ),
    // The governed SEL section (sel_profile, migration 0300) when the revision
    // carries one: validated, and — present but invalid — reported and withheld
    // (never silently replaced). A revision with NO governed section (legacy, or
    // none produced) falls back to the adult-synthesis SEL facts, exactly the
    // pre-0300 family behaviour (P03-F5) — the 1.0 synthesis is never relabelled
    // as a governed result, it is only the fallback source for the SEL section.
    selProfile:
      revision.selProfile !== undefined && revision.selProfile !== null
        ? parsedSel(revision, onInvalidSection)
        : familySelProfile(revision, input.bundleContributors),
    regulationSupports: Array.isArray(synthesis.regulationSupports) ? synthesis.regulationSupports : [],
    strengths: strings(synthesis.strengths),
    interestsAndMotivators: strings(synthesis.interestsAndMotivators),
    evidenceSufficiency: Array.isArray(synthesis.evidenceSufficiency) ? synthesis.evidenceSufficiency : null,
    contradictions: Array.isArray(synthesis.contradictions) ? synthesis.contradictions : [],
    missingEvidence: Array.isArray(synthesis.missingEvidence) ? synthesis.missingEvidence : [],
    fieldProvenanceSummary: summarizeFieldProvenance(revision.fieldProvenance),
    evidenceProvenance: Array.isArray(revision.evidenceProvenance) ? revision.evidenceProvenance : [],
    createdAt,
    effectiveAt: isoOrNull(revision.effectiveAt) ?? createdAt,
    guardianReviewStatus: (revision.guardianReviewStatus ?? "pending") as GuardianReviewStatus,
    guardianAcknowledgement: ack
      ? {
          decision: ack.decision,
          actorUserId: ack.actorUserId,
          actorRole: ack.actorRole,
          note: ack.note,
          at: isoOrThrow(ack.createdAt),
        }
      : null,
    professionalReviewStatus: professionalReviewStatusFor(revision),
    newerPendingRevision: pending ? { revisionId: pending.id, profileVersion: pending.profileVersion } : null,
    assessment: measuredAt ? { assessedAt: measuredAt, ...(startedAt ? { startedAt } : {}) } : null,
    discovery,
    newerRevisions: {
      newestPending: pending
        ? { revisionId: pending.id, profileVersion: pending.profileVersion, createdAt: isoOrThrow(pending.createdAt) }
        : null,
      newerNonGoverningCount: input.newerRevisions.newerNonGoverningCount,
    },
    authorization: {
      audience: input.authorization.audience as FamilyViewAudience,
      fingerprint: input.authorization.fingerprint,
    },
    placementAreas: familyPlacementAreas(discovery, academicPlacements, input.servedPlacementBank),
  };
}
