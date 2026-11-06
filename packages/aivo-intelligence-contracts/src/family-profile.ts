/**
 * Family learning profile wire 2.0 / 2.1 and the care-team projection (V1.6
 * additive — implementation contract §2.4; 2.1 is V1.7, BK-F3).
 *
 *   GET …/profile/family-view                → FamilyLearningProfileViewV2_1
 *                                              (a 2.0 server: FamilyLearningProfileViewV2)
 *   GET …/profile/care-team-view?role=…      → RoleScopedPlacementSummary
 *
 * Web and native import these types; the design handoff's local
 * `family-learning-profile.v2.ts` / `team.v2.ts` shapes become re-exports or
 * adapters over them (no second definition).
 *
 * Invariants enforced by shape (see `./schema`):
 * - Every 1.0 field keeps its name and type (`calibration` stays
 *   "point" | "band"; `confidence` stays on the wire, null for new rows).
 * - θ and SE never reach these wires: placements carry the projected
 *   `MeasurementClaim`, counts and evidence dates only.
 * - Precision is decided by ONE rule, shared by server, web and native
 *   (`resolvePlacementPrecisionDisplay`). It never reads
 *   `exactGradeEquivalent`.
 * - Discovery coverage is always exactly four areas (`basis` says persisted
 *   vs legacy-inferred); Speech/SEL sections carry no academic keys.
 * - 2.1 adds ONE field, `placementAreas` (one row per reported subject,
 *   `derivePlacementAreas`); every 2.0 field keeps its name, type and
 *   meaning, so a 2.0 reader reads a 2.1 view as 2.0 (`isFamilyViewVersion2x`).
 * - The care-team DTO is built by ALLOWLIST from the governing revision;
 *   `omitted` names every withheld group so clients render truthful locked
 *   rows. In v1 independent-vs-supported levels, guardian notes and evidence
 *   provenance are withheld from every care-team role (always listed). A
 *   caregiver is supports-only in v1: `academic_levels` is always omitted and
 *   no class target or instructional start is present.
 */

import type {
  AcademicDiscoveryAreaKey,
  CoverageState,
  DiscoveryAreaKey,
  DiscoveryBundleCoverage,
  ElaSubdomainKey,
  PlacementAreas,
} from "./discovery.js";
import type {
  CommunicationDimensionKey,
  CommunicationProfile,
  ReportedCommunication,
  SelProfile,
} from "./learner-profile-sections.js";
import type {
  CalibrationArtifactScope,
  EvidenceSufficiencyLevel,
  MeasurementClaim,
} from "./subject-measurement.js";

/* ------------------------------ Versioning ----------------------------- */

export const FAMILY_VIEW_VERSION_2 = "family-learning-profile/2.0" as const;
export type FamilyViewVersion2 = typeof FAMILY_VIEW_VERSION_2;

/** 2.1 (V1.7 additive, BK-F3): 2.0 plus `placementAreas`. */
export const FAMILY_VIEW_VERSION_2_1 = "family-learning-profile/2.1" as const;
export type FamilyViewVersion2_1 = typeof FAMILY_VIEW_VERSION_2_1;

const FAMILY_VIEW_V2X_RE = /^family-learning-profile\/2\.(0|[1-9]\d*)$/;

/**
 * True for every 2.x minor (2.0, 2.1, …). The minor rule: a 2.x reader reads
 * any 2.y view as 2.0 plus fields it may ignore, so a reader that branches on
 * "is this a 2.0-family server" never mistakes a newer minor for 1.0.
 */
export function isFamilyViewVersion2x(version: unknown): boolean {
  return typeof version === "string" && FAMILY_VIEW_V2X_RE.test(version);
}

/* ------------------------------ Vocabulary ----------------------------- */

/** Where a placement on the governing revision came from. */
export const FAMILY_PLACEMENT_SOURCES = ["baseline", "carried_forward", "recommendation", "legacy"] as const;
export type FamilyPlacementSource = (typeof FAMILY_PLACEMENT_SOURCES)[number];

/** Whether a placement's subject is one of the four Discovery areas. */
export const BASELINE_SCOPES = ["in_blueprint", "out_of_blueprint"] as const;
export type BaselineScope = (typeof BASELINE_SCOPES)[number];

export const GUARDIAN_REVIEW_STATUSES = ["pending", "acknowledged", "changes_requested"] as const;
export type GuardianReviewStatus = (typeof GUARDIAN_REVIEW_STATUSES)[number];

export const PROFESSIONAL_REVIEW_STATUSES = [
  "not_required",
  "pending",
  "approved",
  "rejected",
  "superseded",
] as const;
export type ProfessionalReviewStatus = (typeof PROFESSIONAL_REVIEW_STATUSES)[number];

/** Proven audiences of the family view (owner or guardian seat; audited support). */
export const FAMILY_VIEW_AUDIENCES = ["guardian", "platform_support"] as const;
export type FamilyViewAudience = (typeof FAMILY_VIEW_AUDIENCES)[number];

/* ------------------------------ Placements ----------------------------- */

/** Calibration artifact as the family wire projects it (no key/digest). */
export interface FamilyCalibrationArtifact {
  artifactId: string;
  scope: CalibrationArtifactScope;
  approvedAt?: string;
}

/** Counts only — never θ, SE or an item-count "confidence". */
export interface FamilyPlacementEstimate {
  independentCount: number;
  supportedCount: number;
  evidenceCount: number;
}

/** Staleness is a server policy decision, never a client date calculation. */
export interface FamilyPlacementEvidence {
  assessedAt: string | null;
  stale: boolean;
  staleSince: string | null;
  sufficiency: EvidenceSufficiencyLevel;
}

/** family-learning-profile/1.0 placement — names and types unchanged. */
export interface FamilyAcademicPlacement {
  subjectKey: string;
  targetGrade: string | null;
  currentIndependentLevel: string | null;
  currentSupportedLevel: string | null;
  currentInstructionalLevel: string | null;
  /** @deprecated Item-count heuristic; null on every new row. Use `evidence.sufficiency`. */
  confidence: number | null;
  evidenceSources: string[];
  calibration: "point" | "band";
  bandLabel: string | null;
  /** Kept for 1.0 consumers; precision is NEVER decided from it. */
  exactGradeEquivalent: string | null;
  precisionReason: string | null;
  lastUpdatedAt: string | null;
}

/** family-learning-profile/2.0 placement: 1.0 fields plus the additive block. */
export interface FamilyAcademicPlacementV2 extends FamilyAcademicPlacement {
  /** Server claim, projected (no θ/SE). */
  precision: MeasurementClaim;
  estimate: FamilyPlacementEstimate;
  calibrationArtifact: FamilyCalibrationArtifact | null;
  evidence: FamilyPlacementEvidence;
  supportedEvidence: { conditionKeys: string[] } | null;
  /** Academic areas only — an academic `social`/`speech` placement is never a Speech/SEL result. */
  baselineArea: AcademicDiscoveryAreaKey | null;
  /** Present iff baselineArea === "ela" (a legacy umbrella `ela` key is the historical reading key). */
  subdomain?: ElaSubdomainKey;
  source: FamilyPlacementSource;
  baselineScope: BaselineScope;
  /**
   * K-T4: the language this placement was measured in ("en", "es", …), so
   * the report can say so; null when nothing was measured. Optional for 2.0
   * producers written before K-T4; assessment-svc always sends it.
   */
  measuredInLanguage?: string | null;
}

/* ------------------------------ Family view ---------------------------- */

export interface FamilyGuardianAcknowledgement {
  decision: string;
  actorUserId: string;
  actorRole: string;
  note: string | null;
  at: string;
}

export interface FamilyNewerRevisions {
  newestPending: { revisionId: string; profileVersion: number; createdAt: string } | null;
  /** Revisions newer than the governing one that do not govern (pending, rejected…). */
  newerNonGoverningCount: number;
}

export interface ProfileAuthorization<TAudience extends string = string> {
  audience: TAudience;
  /** Opaque grant fingerprint; clients key caches on learnerId + revisionId + fingerprint. */
  fingerprint: string;
}

export interface FamilyLearningProfileViewV2 {
  familyViewVersion: FamilyViewVersion2;
  learnerId: string;
  revisionId: string;
  profileVersion: number;
  revisionReason: string;
  exactEnrolledGrade: string | null;
  normalizedAssessmentBand: string | null;
  targetCurriculumGrade: string | null;
  curriculumFramework: string | null;
  assessmentMethod: string | null;
  calibrationVersion: string | null;
  academicPlacements: FamilyAcademicPlacementV2[];
  accessProfile: Record<string, unknown>;
  accommodations: unknown[];
  prerequisiteGaps: unknown[];
  /** 2.0: the MEASURED Speech section (null until a governed measure exists). */
  communicationProfile: CommunicationProfile | null;
  /** 2.0: the 1.0 adult-reported communication synthesis, moved off `communicationProfile`. */
  reportedCommunication: ReportedCommunication | null;
  selProfile: SelProfile | null;
  regulationSupports: unknown[];
  strengths: string[];
  interestsAndMotivators: string[];
  /** 1.0 wire value: the synthesis' per-domain entries, or null — always present. */
  evidenceSufficiency: unknown[] | null;
  contradictions: unknown[];
  missingEvidence: unknown[];
  fieldProvenanceSummary: Record<
    string,
    { evidenceCount: number; sourceRoles: string[]; contradiction: boolean }
  >;
  evidenceProvenance: unknown[];
  createdAt: string;
  effectiveAt: string;
  guardianReviewStatus: GuardianReviewStatus;
  guardianAcknowledgement: FamilyGuardianAcknowledgement | null;
  professionalReviewStatus: ProfessionalReviewStatus;
  /** 1.0 field, kept: mirrors `newerRevisions.newestPending` (without createdAt). */
  newerPendingRevision: { revisionId: string; profileVersion: number } | null;
  /** When the measured evidence was collected — never refreshed by an adult action. */
  assessment: { assessedAt: string; startedAt?: string } | null;
  /** Always four areas; `basis` says persisted vs legacy-inferred. */
  discovery: DiscoveryBundleCoverage;
  newerRevisions: FamilyNewerRevisions;
  authorization: ProfileAuthorization<FamilyViewAudience>;
}

/**
 * family-learning-profile/2.1: the 2.0 view plus `placementAreas`. `discovery`
 * stays the exact four-area Discovery coverage; placement areas are subject
 * rows beside it, never a fifth area.
 */
export interface FamilyLearningProfileViewV2_1 extends Omit<FamilyLearningProfileViewV2, "familyViewVersion"> {
  familyViewVersion: FamilyViewVersion2_1;
  /** One row per reported subject (contracts `derivePlacementAreas`); a subject without a row has no state. */
  placementAreas: PlacementAreas;
}

/* ---------------------------- Care-team view --------------------------- */

export const CARE_TEAM_ROLES = ["teacher", "therapist", "caregiver"] as const;
export type CareTeamRole = (typeof CARE_TEAM_ROLES)[number];

/** Field groups a care-team grant can withhold; every withheld group is listed. */
export const OMITTED_GROUPS = [
  "academic_levels",
  "independent_vs_supported",
  "guardian_notes",
  "evidence_provenance",
  "sel_skills",
  "communication_dimensions",
  "clinical_supports",
] as const;
export type OmittedGroup = (typeof OMITTED_GROUPS)[number];

/**
 * Groups withheld from EVERY care-team role in v1 (contract §7): the DTO has
 * no field for any of them, so each is always listed and always renders its
 * locked row. The other groups follow the caller's grant tiers.
 */
export const CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS = [
  "independent_vs_supported",
  "guardian_notes",
  "evidence_provenance",
] as const satisfies readonly OmittedGroup[];

export interface RoleScopedAreaSummary {
  key: DiscoveryAreaKey;
  /** Academic areas only; null for Speech/SEL and whenever `academic_levels` is omitted. */
  classTarget: string | null;
  instructionalStart: string | null;
  supports: string[];
  evidence: { assessedAt: string | null; state: CoverageState };
}

export interface RoleScopedPlacementSummary {
  role: CareTeamRole;
  learnerLabel: string;
  revisionId: string;
  profileVersion: number;
  /** ISO — clients format labels. */
  approvedAt: string | null;
  /** EXACTLY 4, in DISCOVERY_AREA_KEYS order. */
  areas: RoleScopedAreaSummary[];
  communication: {
    dimensions: Array<{ key: CommunicationDimensionKey; level: string }>;
    accessMode: string | null;
    measureId: string | null;
  } | null;
  sel: { supports: string[]; strengths: string[] | null } | null;
  readingDemand: string | null;
  /**
   * Every group the grant withholds — drives locked rows. Always includes
   * CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS (and `academic_levels` for a
   * caregiver). A group is listed because the grant excludes it, never
   * because the learner has no data for it: absent data is its own typed
   * state (a null section, an area's coverage state).
   */
  omitted: OmittedGroup[];
  authorization: ProfileAuthorization<CareTeamRole>;
}

/* --------------------------- Precision display ------------------------- */

export const PRECISION_DISPLAY_KINDS = ["point", "band", "none"] as const;
export type PrecisionDisplayKind = (typeof PRECISION_DISPLAY_KINDS)[number];

/**
 * Why a placement displays the way it does (machine codes; copy lives in
 * i18n catalogs):
 * - `calibrated` — point: the point rule holds.
 * - `band_claim` — band: a 2.0 range / policy-band claim with a label.
 * - `v1_band` — band: a 1.0 server's band (no 2.0 claim on the wire).
 * - `no_artifact` / `artifact_unapproved` / `non_finite_bounds` /
 *   `inverted_bounds` — a point claim that failed the point rule; it
 *   degrades to its band label, or to none.
 * - `no_band_label` — none: a range / policy-band claim without any label.
 * - `unmeasured` — none: the server says not yet measured.
 * - `legacy` — none: a stored legacy level, uncalibrated.
 * - `no_precision` — none: a 1.0 server sent no band.
 */
export const PRECISION_DISPLAY_REASONS = [
  "calibrated",
  "band_claim",
  "v1_band",
  "no_artifact",
  "artifact_unapproved",
  "non_finite_bounds",
  "inverted_bounds",
  "no_band_label",
  "unmeasured",
  "legacy",
  "no_precision",
] as const;
export type PrecisionDisplayReason = (typeof PRECISION_DISPLAY_REASONS)[number];

export interface PlacementPrecisionDisplay {
  kind: PrecisionDisplayKind;
  /** Reporting-scale value — point only. */
  value: number | null;
  /** Reporting-scale bounds — point only. */
  lower: number | null;
  upper: number | null;
  /** Band label — band only. */
  bandLabel: string | null;
  /** True only for a point backed by a `test_only` artifact ("(test-only contract)"). */
  testOnlyContract: boolean;
  reason: PrecisionDisplayReason;
}

/**
 * The fields the point rule reads. Every field is optional so a 1.0 server's
 * placement (no `precision`, no `calibrationArtifact`) goes through the same
 * rule. `exactGradeEquivalent` is deliberately absent: it is never read.
 */
export interface PlacementPrecisionInput {
  calibration?: "point" | "band" | null;
  bandLabel?: string | null;
  precision?: MeasurementClaim | null;
  calibrationArtifact?: FamilyCalibrationArtifact | null;
}

function nonEmptyLabel(label: unknown): string | null {
  return typeof label === "string" && label.trim().length > 0 ? label.trim() : null;
}

function isFiniteNumber(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

/**
 * THE point rule (UI and server agree). Render a point iff
 * `precision.kind === "point"` AND `precision.value/lower/upper` are finite
 * (and ordered lower ≤ value ≤ upper) AND `calibrationArtifact` is present
 * AND (`scope === "test_only"` → label "(test-only contract)";
 * `scope === "production"` → `approvedAt` present).
 *
 * Anything else degrades to a band — `precision.bandLabel`, falling back to
 * the 1.0 `bandLabel` only when `calibration === "band"` — or to none
 * ("Not yet measured"). An `unmeasured` or `legacy_uncalibrated` claim is an
 * explicit server statement and is never upgraded to a band from the 1.0
 * fields. `exactGradeEquivalent` is never read.
 */
export function resolvePlacementPrecisionDisplay(
  placement: PlacementPrecisionInput | null | undefined,
): PlacementPrecisionDisplay {
  const none = (reason: PrecisionDisplayReason): PlacementPrecisionDisplay => ({
    kind: "none",
    value: null,
    lower: null,
    upper: null,
    bandLabel: null,
    testOnlyContract: false,
    reason,
  });
  if (!placement) return none("no_precision");

  const claim = placement.precision ?? null;
  const v1Band = placement.calibration === "band" ? nonEmptyLabel(placement.bandLabel) : null;
  const degrade = (reason: PrecisionDisplayReason, absent: PrecisionDisplayReason): PlacementPrecisionDisplay => {
    const label = nonEmptyLabel(claim?.bandLabel) ?? v1Band;
    return label === null
      ? none(absent)
      : { kind: "band", value: null, lower: null, upper: null, bandLabel: label, testOnlyContract: false, reason };
  };

  if (claim === null) return v1Band === null ? none("no_precision") : degrade("v1_band", "no_precision");

  switch (claim.kind) {
    case "legacy_uncalibrated":
      return none("legacy");
    case "unmeasured":
      return none("unmeasured");
    case "range":
    case "policy_band":
      return degrade("band_claim", "no_band_label");
    case "point": {
      const { value, lower, upper } = claim;
      if (!isFiniteNumber(value) || !isFiniteNumber(lower) || !isFiniteNumber(upper)) {
        return degrade("non_finite_bounds", "non_finite_bounds");
      }
      if (lower > value || value > upper) return degrade("inverted_bounds", "inverted_bounds");
      const artifact = placement.calibrationArtifact ?? null;
      if (artifact === null || nonEmptyLabel(artifact.artifactId) === null) {
        return degrade("no_artifact", "no_artifact");
      }
      if (artifact.scope !== "test_only" && !(artifact.scope === "production" && nonEmptyLabel(artifact.approvedAt))) {
        return degrade("artifact_unapproved", "artifact_unapproved");
      }
      return {
        kind: "point",
        value,
        lower,
        upper,
        bandLabel: null,
        testOnlyContract: artifact.scope === "test_only",
        reason: "calibrated",
      };
    }
    default:
      return none("no_precision");
  }
}
