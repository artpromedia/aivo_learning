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
 *     revision carries it, else THE legacy rule (`legacyInferredCoverage`);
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
  legacyInferredCoverage,
  type CareTeamRole,
  type CommunicationProfile,
  type CoverageState,
  type DiscoveryAreaKey,
  type DiscoveryBundleCoverage,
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

/**
 * The coverage the area states come from: the persisted bundle coverage when
 * the revision carries a valid one, else THE legacy rule over the revision's
 * placement keys. The legacy rule's states are a function of the keys alone;
 * the context fields below only satisfy its signature — this object never
 * leaves this module and none of its identity or count fields is read (the
 * 2.0 family projector owns emitting a full legacy `discovery` block).
 */
function coverageFor(revision: CareTeamProjectionRevision, now: Date): DiscoveryBundleCoverage {
  const persisted = discoveryBundleCoverageSchema.safeParse(revision.discoveryCoverage);
  if (persisted.success) return persisted.data as DiscoveryBundleCoverage;
  return legacyInferredCoverage(Object.keys(record(revision.academicPlacements)), {
    bundleId: revision.id,
    coverageBlueprintVersion: "legacy_inferred",
    coverageBlueprintHash: "",
    status: "complete",
    resumable: false,
    breaksTaken: 0,
    evaluatedAt: now.toISOString(),
    itemsNeeded: { math: 0, "ela.reading": 0, "ela.writing": 0, speech: 0, sel: 0 },
  });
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

/** First whitespace token of the learner's name — a first name, never the full name. */
export function careTeamLearnerLabel(name: string | null | undefined): string {
  return typeof name === "string" ? name.trim().split(/\s+/)[0] : "";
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
  now: Date,
): RoleScopedPlacementSummary {
  if (!(CARE_TEAM_ROLES as readonly string[]).includes(decision.audience)) {
    throw new TypeError(`care-team projection requires a care-team audience, got ${decision.audience}`);
  }
  const role = decision.audience as CareTeamRole;
  const granted = (group: string) => decision.tiers[group] === true;
  const academicLevels = granted("academic_levels");

  const coverage = coverageFor(revision, now);
  const areaCoverage = new Map(coverage.areas.map((a) => [a.key, a]));
  const sections = placementsBySection(revision.academicPlacements);
  const supports = instructionalSupports(revision, granted("clinical_supports"));
  const speech = parsedSpeech(revision);
  const sel = parsedSel(revision);

  const stateOf = (key: DiscoveryAreaKey): CoverageState => areaCoverage.get(key)?.state ?? "not_started";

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
    readingDemand: academicLevels ? nonEmpty(record(revision.accessProfile).readingAccessLevel) : null,
    omitted: OMITTED_GROUPS.filter((group) => !granted(group)),
    authorization: { audience: role, fingerprint: decision.fingerprint },
  };
}
