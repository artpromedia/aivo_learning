/**
 * Curriculum authority graph contracts (CC-12) — the shared vocabulary for
 * "which authority, which edition, which language, which grade scheme
 * governs a learner's curriculum", replacing the country-level framework
 * placeholders.
 *
 * Mirrors `services/curriculum-svc/src/curriculum_svc/authority_graph.py`,
 * `authority_resolver.py` and `coverage.py` exactly. The Python service is
 * the producer; the golden cases it commits
 * (`data/authority_resolver_golden_cases.json`) are validated against the
 * Zod schemas in `./schema` and the generated JSON Schema artifacts, so the
 * three descriptions of the wire shape are proven to agree.
 *
 * Invariants carried by shape:
 * - A resolution is EITHER `resolved` with every pin present (authority,
 *   edition, language, grade scheme) OR `unresolved` with a closed reason,
 *   a `selectionRequired` flag and the candidate authorities. There is no
 *   third state and no "best guess".
 * - Coverage is a closed ladder; `registered` means "exists in the graph"
 *   and nothing more. `training_eligible` and `certified` are never derived
 *   from curriculum presence.
 * - A legacy country code is an ALIAS; a lossy alias carries its loss
 *   reason and never a default authority.
 */

/** Authority types in the graph (`authority_graph.AUTHORITY_TYPES`). */
export const CURRICULUM_AUTHORITY_GRAPH_TYPES = [
  "national",
  "federal_context",
  "constituent_nation",
  "state",
  "province",
  "territory",
  "land",
  "emirate",
  "board",
  "district",
  "consortium",
  "coordination",
  "regulator",
  "school_framework",
  "homeschool",
  "platform",
] as const;
export type CurriculumAuthorityGraphType = (typeof CURRICULUM_AUTHORITY_GRAPH_TYPES)[number];

/** The coverage ladder, foundational → strongest (`authority_graph.COVERAGE_STATES`). */
export const CURRICULUM_COVERAGE_STATES = [
  "registered",
  "source_discovered",
  "reference_ingested",
  "crosswalked",
  "content_grounded",
  "training_eligible",
  "certified",
] as const;
export type CurriculumCoverageState = (typeof CURRICULUM_COVERAGE_STATES)[number];

/** How a coverage cell's edition was attributed. */
export const CURRICULUM_VERSION_ATTRIBUTIONS = ["sole_edition", "declared", "unattributed"] as const;
export type CurriculumVersionAttribution = (typeof CURRICULUM_VERSION_ATTRIBUTIONS)[number];

/** Evidence tier a resolved pin came from (`authority_resolver.EVIDENCE_KINDS`). */
export const CURRICULUM_RESOLUTION_EVIDENCE = [
  "pinned_version",
  "school_pin",
  "district_pin",
  "district_catalogue",
  "parent_selection",
  "learner_pin",
  "jurisdiction_default",
  "national_default",
] as const;
export type CurriculumResolutionEvidence = (typeof CURRICULUM_RESOLUTION_EVIDENCE)[number];

/** Closed set of unresolved reasons (`authority_resolver.UNRESOLVED_REASONS`). */
export const CURRICULUM_UNRESOLVED_REASONS = [
  "country_missing",
  "country_unknown",
  "subdivision_unknown",
  "selection_required",
  "homeschool_selection_required",
  "postal_code_malformed",
  "postal_code_not_mapped",
  "district_unknown",
  "district_multiple_frameworks",
  "authority_unknown",
  "authority_not_selectable",
  "conflicting_assignment",
  "pinned_version_unknown",
  "no_edition_effective",
  "edition_ambiguous",
  "language_unavailable",
  "language_selection_required",
  "grade_scheme_unmapped",
  "grade_band_unrecognized",
] as const;
export type CurriculumUnresolvedReason = (typeof CURRICULUM_UNRESOLVED_REASONS)[number];

/** Scopes an explicit authority pin may carry (`jurisdiction.AUTHORITY_PIN_SCOPES`). */
export const CURRICULUM_AUTHORITY_PIN_SCOPES = ["school", "district", "learner_homeschool"] as const;
export type CurriculumAuthorityPinScope = (typeof CURRICULUM_AUTHORITY_PIN_SCOPES)[number];

/** One immutable edition row of an authority's framework. */
export interface CurriculumAuthorityEdition {
  versionId: string;
  authorityId: string;
  edition: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  supersedesVersionId: string | null;
  /** DERIVED from other rows' `supersedes` links; never stored on the row. */
  supersededByVersionId: string | null;
  languages: string[];
  gradeSchemeId: string | null;
  /** Platform subject ids this edition is evidenced to cover (may be empty — see the authority's `subjectsEvidence`). */
  subjects: string[];
  sourceCardIds: string[];
  evidence: string;
  /** Content digest of the stored fields — proof a successor never mutates it. */
  recordDigest: string;
}

/** A registered authority — a registration, never a coverage claim. */
export interface CurriculumAuthorityRecord {
  authorityId: string;
  displayName: string;
  authorityType: CurriculumAuthorityGraphType;
  /** ISO-3166 country then optional ISO-3166-2 subdivision; empty = international. */
  jurisdictionPath: string[];
  parentAuthorityId: string | null;
  frameworkFamilyId: string | null;
  frameworkFamilyName: string | null;
  legacyFrameworkCode: string | null;
  languages: string[];
  gradeSchemeId: string | null;
  /**
   * Platform subject ids the framework is EVIDENCED to cover. `[]` with
   * `subjectsEvidence === "not_evidenced"` is the honest default; a list is
   * never inferred from the jurisdiction or the framework name.
   */
  subjects: string[];
  /** What evidences `subjects`; exactly `"not_evidenced"` when the list is empty. */
  subjectsEvidence: string;
  editions: CurriculumAuthorityEdition[];
  syncSourceIds: string[];
  sourceCardIds: string[];
  selectable: boolean;
  notes: string;
}

export interface CurriculumCoverageCounts {
  referenceIngested: number;
  crosswalked: number;
  contentGrounded: number;
  trainingEligible: number;
  certified: number;
}

export interface CurriculumCoverageCell {
  authorityId: string;
  authorityVersionId: string | null;
  versionAttribution: CurriculumVersionAttribution;
  subject: string;
  gradeBand: string;
  /** null = content language not evidenced; never guessed. */
  language: string | null;
  counts: CurriculumCoverageCounts;
  state: CurriculumCoverageState;
}

/** Honest, catalogue-derived coverage for one authority. */
export interface CurriculumAuthorityCoverage {
  authorityId: string;
  state: CurriculumCoverageState;
  contentServed: boolean;
  trainingEligible: boolean;
  certified: boolean;
  sourceDiscovered: boolean;
  totals: CurriculumCoverageCounts;
  cells: CurriculumCoverageCell[];
  /** Framework families served in this authority's jurisdiction — NOT its coverage unless `isOwnFramework`. */
  frameworksServedInJurisdiction: Array<{
    frameworkFamilyId: string;
    ownerAuthorityId: string;
    skills: number;
    isOwnFramework: boolean;
  }>;
  derivedFrom: { curriculumVersion: string; graphVersion: string };
  note: string;
}

export interface CurriculumGradeSchemePin {
  schemeId: string | null;
  mapped: boolean;
}

export interface CurriculumGradePin {
  requestedLabel: string;
  nativeLabel: string;
  normalizedBands: string[];
  entryAge: number;
  exitAge: number;
}

export interface CurriculumResolvedJurisdiction {
  country: string;
  subdivision: string | null;
  /** Display name of the subdivision ("Minnesota"); the legacy `region` field carries the CODE ("MN"). */
  subdivisionName: string | null;
  path: string[];
  jurisdictionDefaultAuthorityId: string | null;
  districtId: string | null;
  districtName: string | null;
}

export interface CurriculumAuthorityCandidate {
  authorityId: string;
  displayName: string;
  authorityType: CurriculumAuthorityGraphType;
  jurisdictionPath: string[];
  frameworkFamilyId: string | null;
  selectable: boolean;
  coverageState: CurriculumCoverageState;
}

export interface CurriculumEvidenceConsidered {
  tier: string;
  authorityId?: string;
  scopeId?: string;
  districtId?: string;
  frameworks?: string[];
  path?: string[];
}

export interface CurriculumResolvedAuthority {
  status: "resolved";
  evidence: CurriculumResolutionEvidence;
  authorityId: string;
  /** The authority whose framework family the coverage was derived for (a school-framework choice delegates). */
  coverageAuthorityId: string;
  authorityDisplayName: string;
  authorityType: CurriculumAuthorityGraphType;
  jurisdictionPath: string[];
  frameworkFamilyId: string | null;
  legacyFrameworkCode: string | null;
  authorityVersionId: string;
  edition: string;
  editionEffectiveFrom: string | null;
  editionEffectiveTo: string | null;
  editionSupersededByVersionId: string | null;
  editionEvidence: string;
  /**
   * EXACT: the edition's single published language, or the one the caller
   * requested. A multilingual edition with no requested language is never
   * `resolved` — it is `unresolved` with `language_selection_required`.
   */
  language: string;
  availableLanguages: string[];
  gradeScheme: CurriculumGradeSchemePin;
  gradePin: CurriculumGradePin | null;
  asOf: string;
  resolvedJurisdiction: CurriculumResolvedJurisdiction | null;
  districtId: string | null;
  districtName: string | null;
  coverage: CurriculumAuthorityCoverage | null;
  overridden: Array<{ tier: string; authorityId: string; why: string }>;
  evidenceConsidered: CurriculumEvidenceConsidered[];
  warnings: string[];
  graphVersion: string;
}

export interface CurriculumUnresolvedAuthority {
  status: "unresolved";
  reason: CurriculumUnresolvedReason;
  selectionRequired: boolean;
  candidates: CurriculumAuthorityCandidate[];
  /** Non-empty for the language reasons: the languages the edition is published in. */
  availableLanguages: string[];
  message: string;
  resolvedJurisdiction: CurriculumResolvedJurisdiction | null;
  evidenceConsidered: CurriculumEvidenceConsidered[];
  warnings: string[];
  graphVersion: string;
}

/** Exact pins, or an explicit unresolved result — never a guess. */
export type CurriculumAuthorityResolution = CurriculumResolvedAuthority | CurriculumUnresolvedAuthority;

/** A legacy country-level registry code and what it maps to now. */
export interface CurriculumAuthorityAlias {
  alias: string;
  aliasKind: "legacy_country_code" | "iso_country_code";
  isoCountry: string;
  defaultAuthorityId: string | null;
  candidateAuthorityIds: string[];
  lossy: boolean;
  lossReason: string | null;
  legacyFrameworkName: string;
  legacyFrameworkCode: string;
  legacyGradeScheme: string;
}
