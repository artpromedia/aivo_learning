/**
 * Family-facing canonical learning profile (assessment-svc WS5):
 *
 *   GET  /api/assessments/learner/:learnerId/profile/family-view
 *   POST /api/assessments/learner/:learnerId/profile/revisions/:revisionId/acknowledge
 *
 * Wire twin of services/assessment-svc/src/routes/family-learning-profile.ts
 * (served as "family-learning-profile/2.1"; 2.0 and 1.0 servers still parse —
 * see family-learning-profile.server-wire.test.ts, which reads the
 * projector's own golden payloads), reached through the BFF
 * assessment proxy with the caller's own identity. Three separations the
 * server enforces and this client never blurs:
 *   - the MEASURED placement is immutable here — no write on this wire can
 *     carry a level;
 *   - the guardian acknowledgement pins to ONE revision uuid (a superseded
 *     revision answers a typed 409, surfaced as a typed conflict below);
 *   - professional review is its own status, never conflated.
 *
 * family-learning-profile/2.0 (implementation contract §2.4) is ADDITIVE:
 * every 1.0 field keeps its name and type, and the 2.0 fields below are
 * optional here because a 1.0 server omits them. Their shapes are the
 * @aivo/aivo-intelligence-contracts types, imported — never redefined. The
 * Speech/SEL sections and Discovery coverage are read through the structural
 * parsers at the bottom of this file, so a web/server version skew degrades
 * to a typed "not yet" state, never a crash or a fabricated section.
 *
 * family-learning-profile/2.1 (BK-F3) adds ONE field, `placementAreas` (one
 * row per reported subject), read through `parsePlacementAreas`; every 2.0
 * field is unchanged, so a 2.0 reader reads a 2.1 view as 2.0.
 */
import {
  COMMUNICATION_DIMENSION_KEYS,
  COMMUNICATION_EVIDENCE_SOURCES,
  COVERAGE_BASES,
  COVERAGE_REASONS,
  COVERAGE_STATES,
  DISCOVERY_AREA_KEYS,
  DISCOVERY_BUNDLE_STATUSES,
  ELA_SUBDOMAIN_KEYS,
  MEASURE_KINDS,
  PLACEMENT_AREAS_VERSION,
  PLACEMENT_AREA_REASONS,
  REPORTED_COMMUNICATION_SOURCE_ROLES,
  SEL_SETTINGS,
  SEL_SKILL_KEYS,
  SEL_SOURCE_ROLES,
  SUBJECT_IDS,
  findAcademicKeyPaths,
  placementAreaSourceOf,
  type CommunicationDimension,
  type CommunicationProfile,
  type DiscoveryAreaCoverage,
  type DiscoveryAreaKey,
  type DiscoveryBundleCoverage,
  type DiscoverySubdomainCoverage,
  type ElaSubdomainKey,
  type FamilyAcademicPlacement as FamilyAcademicPlacementV1Wire,
  type FamilyAcademicPlacementV2 as FamilyAcademicPlacementV2Wire,
  type FamilyLearningProfileViewV2 as FamilyLearningProfileViewV2Wire,
  type FamilyLearningProfileViewV2_1 as FamilyLearningProfileViewV2_1Wire,
  type PlacementArea,
  type PlacementAreas,
  type ReportedCommunication,
  type SelProfile,
  type SelSkill,
  type SelSource,
} from "@aivo/aivo-intelligence-contracts";
import type { ID, Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

/** The 2.0 additive placement block (precision claim, counts, evidence
 *  dates, calibration artifact, supported evidence, baseline area/source). */
type FamilyPlacementV2Fields = Omit<FamilyAcademicPlacementV2Wire, keyof FamilyAcademicPlacementV1Wire>;

/**
 * One placement as served: the 1.0 contract placement plus the 2.0 block,
 * which is absent on a 1.0 server. Precision is decided ONLY by the contracts'
 * point rule (lib/family/learning-profile-model `precisionLabelFor`); a
 * `calibration: "point"` or an `exactGradeEquivalent` alone never makes a
 * point.
 */
export type FamilyAcademicPlacement = FamilyAcademicPlacementV1Wire & Partial<FamilyPlacementV2Fields>;

export interface FamilyGuardianAcknowledgement {
  decision: string;
  actorUserId: string;
  actorRole: string;
  note: string | null;
  at: string;
}

export type FamilyProfessionalReviewStatus =
  | "not_required"
  | "pending"
  | "approved"
  | "rejected"
  | "superseded";

export interface FamilyLearningProfileView {
  familyViewVersion: string;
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
  academicPlacements: FamilyAcademicPlacement[];
  accessProfile: Record<string, unknown>;
  accommodations: unknown[];
  prerequisiteGaps: unknown[];
  /** 1.0: the adult-reported synthesis shape; 2.0: the MEASURED Speech
   *  section. Never read raw — `familyViewSections` parses it by shape. */
  communicationProfile: unknown;
  regulationSupports: unknown[];
  strengths: string[];
  interestsAndMotivators: string[];
  evidenceSufficiency: unknown;
  contradictions: unknown[];
  missingEvidence: unknown[];
  fieldProvenanceSummary: Record<
    string,
    { evidenceCount: number; sourceRoles: string[]; contradiction: boolean }
  >;
  evidenceProvenance: unknown[];
  createdAt: string;
  effectiveAt: string;
  guardianReviewStatus: "pending" | "acknowledged" | "changes_requested";
  guardianAcknowledgement: FamilyGuardianAcknowledgement | null;
  professionalReviewStatus: FamilyProfessionalReviewStatus;
  newerPendingRevision: { revisionId: string; profileVersion: number } | null;
  /** NOT served by family-view today — typed so an honest chip can render if
   * the server ever adds provenance here. Absent ⇒ NO source chip renders. */
  sourceMode?: string | null;

  // ---- family-learning-profile/2.0 (absent on a 1.0 server) ----------------
  /** 2.0: the 1.0 adult-reported communication synthesis, moved off
   *  `communicationProfile`. Read through `familyViewSections`. */
  reportedCommunication?: FamilyLearningProfileViewV2Wire["reportedCommunication"];
  /** 2.0: the typed SEL section. Read through `familyViewSections`. */
  selProfile?: FamilyLearningProfileViewV2Wire["selProfile"];
  /** 2.0: Discovery coverage — always four areas. Read through
   *  `familyViewSections` / the model's `discoveryAreasFor`. */
  discovery?: FamilyLearningProfileViewV2Wire["discovery"];
  /** 2.0: when the measured evidence was collected (never refreshed by an
   *  adult action), distinct from `effectiveAt`. */
  assessment?: FamilyLearningProfileViewV2Wire["assessment"];
  newerRevisions?: FamilyLearningProfileViewV2Wire["newerRevisions"];
  authorization?: FamilyLearningProfileViewV2Wire["authorization"];

  // ---- family-learning-profile/2.1 (absent on a 2.0 / 1.0 server) ---------
  /** 2.1: one row per reported subject. Never read raw — `parsePlacementAreas`
   *  / the model's `placementAreasOf`; a subject without a row has no state. */
  placementAreas?: FamilyLearningProfileViewV2_1Wire["placementAreas"];
}

const SVC = "assessment";

function familyProfileUnavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "FAMILY_PROFILE_UNAVAILABLE",
      message: "The learning profile service is not available.",
      ref: "AIVO-FLP-503",
    },
  } as Result<T>);
}

/**
 * The governing revision's family view. Typed resolutions:
 *   - SVC_404 → success(null): no canonical revision exists YET (the server's
 *     no_profile_revision answer) — an honest empty state, not an error card.
 */
export async function getFamilyLearningProfile(
  learnerId: ID,
): Promise<Result<FamilyLearningProfileView | null>> {
  const res = await viaService<FamilyLearningProfileView, FamilyLearningProfileView | null>(
    SVC,
    `/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/family-view`,
    (w) => w,
    () => familyProfileUnavailable<FamilyLearningProfileView | null>(),
  );
  if (res.status === "error" && res.error?.code === "SVC_404") {
    return { status: "success", data: null };
  }
  return res;
}

export type AcknowledgeDecision = "approved" | "changes_requested";

export interface AcknowledgeReceipt {
  acknowledged: boolean;
  replayed: boolean;
  revisionId: string;
  profileVersion: number;
  decision: string;
  guardianReviewStatus: "pending" | "acknowledged" | "changes_requested";
}

/**
 * Pin the guardian's acknowledgement to EXACTLY this revision. The body
 * carries decision (+ optional note) and nothing else — placements are not
 * writable from the family surface by construction.
 */
export function acknowledgeProfileRevision(
  learnerId: ID,
  revisionId: ID,
  decision: AcknowledgeDecision,
  note?: string,
): Promise<Result<AcknowledgeReceipt | null>> {
  return viaServiceWrite<AcknowledgeReceipt, AcknowledgeReceipt | null>(
    SVC,
    `/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/revisions/${encodeURIComponent(revisionId)}/acknowledge`,
    { method: "POST", body: note && note.trim() ? { decision, note: note.trim() } : { decision } },
    (w) => w ?? null,
    () => familyProfileUnavailable<AcknowledgeReceipt | null>(),
  );
}

/**
 * Typed acknowledge failures:
 *   - superseded → the server's 409 revision_superseded, carrying the CURRENT
 *     revision facts (the UI refetches and shows "a newer profile exists");
 *   - seat_denied → 403: the caller can read but holds no guardian seat
 *     (guardian_seat_required) or lacks access entirely.
 */
export type AcknowledgeFailure =
  | { kind: "superseded"; currentRevisionId: string | null; currentProfileVersion: number | null }
  | { kind: "seat_denied" }
  | null;

export function acknowledgeFailure(r: Result<AcknowledgeReceipt | null>): AcknowledgeFailure {
  if (r.status !== "error") return null;
  const code = r.error?.code ?? "";
  const details = (r.error?.details ?? {}) as Record<string, unknown>;
  if (code === "SVC_409" && details.error === "revision_superseded") {
    return {
      kind: "superseded",
      currentRevisionId: typeof details.currentRevisionId === "string" ? details.currentRevisionId : null,
      currentProfileVersion:
        typeof details.currentProfileVersion === "number" ? details.currentProfileVersion : null,
    };
  }
  if (code === "SVC_403" || code === "FORBIDDEN") return { kind: "seat_denied" };
  return null;
}

// ---------------------------------------------------------------------------
// family-learning-profile/2.0 sections — structural parsers
// ---------------------------------------------------------------------------
//
// The server is the only source of these values; the parsers decide nothing
// but SHAPE. A value that is absent, malformed or from the other wire version
// parses to null (the typed "not yet" state) — never a default that reads as
// data. Speech/SEL sections carrying any academic key anywhere (the contracts'
// `findAcademicKeyPaths`) are refused outright: no grade, score or level is
// ever rendered for them.

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
function isOneOf<T extends string>(vocabulary: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (vocabulary as readonly string[]).includes(v);
}
/** A required string list: null when the field is not an array (malformed),
 *  otherwise its string entries. */
const stringList = (v: unknown): string[] | null => (Array.isArray(v) ? v.filter(isStr) : null);

/** Machine codes only — never a learner value (wire keys are clipped). */
function warnWire(message: string): void {
  console.warn(`[learning-profile] ${message}`);
}
const wireKey = (v: unknown): string => (isStr(v) ? `"${v.slice(0, 40)}"` : typeof v);

/**
 * One Discovery area as PARSED from the wire: the contracts' area coverage,
 * with ELA's subdomains keyed by subdomain. A subdomain the server did not
 * report (or served malformed) is absent — never filled from its sibling.
 */
export type ParsedDiscoveryArea = Omit<DiscoveryAreaCoverage, "subdomains"> & {
  /** ELA only (absent for the other areas). */
  subdomains?: Partial<Record<ElaSubdomainKey, DiscoverySubdomainCoverage>>;
};

/**
 * Discovery coverage as PARSED from the wire: the contracts'
 * `DiscoveryBundleCoverage` envelope with its areas keyed by area. Unlike the
 * contract type (always exactly four areas), an area the server did not
 * report or served malformed is ABSENT here, so no caller can iterate a
 * parsed value as if it held all four: the model's `discoveryAreasFor` is the
 * one four-area reader, and it names what the server did not report.
 */
export type ParsedDiscoveryCoverage = Omit<DiscoveryBundleCoverage, "areas"> & {
  areas: Partial<Record<DiscoveryAreaKey, ParsedDiscoveryArea>>;
};

/** The parsed 2.0 sections of one served view (1.0 or 2.0 server). */
export interface FamilyViewSections {
  /** Discovery coverage as served (keyed; areas may be missing); null from a
   *  1.0 server (the model's `discoveryAreasFor` then applies the contracts'
   *  single legacy rule). */
  discovery: ParsedDiscoveryCoverage | null;
  /** The MEASURED Speech section. A 1.0 server's adult-reported intake shape
   *  (no measure, no dimensions) is never read as one. */
  communicationProfile: CommunicationProfile | null;
  /** The adult-reported communication synthesis: the 2.0
   *  `reportedCommunication`, or a 1.0 server's `communicationProfile`. */
  reportedCommunication: ReportedCommunication | null;
  selProfile: SelProfile | null;
  assessment: FamilyLearningProfileViewV2Wire["assessment"];
}

export function familyViewSections(view: FamilyLearningProfileView): FamilyViewSections {
  return {
    discovery: parseDiscoveryCoverage(view.discovery),
    communicationProfile: parseCommunicationProfile(view.communicationProfile),
    // A 1.0 server has no `reportedCommunication` key: its adult-reported
    // shape still lives on `communicationProfile`.
    reportedCommunication: parseReportedCommunication(
      view.reportedCommunication !== undefined ? view.reportedCommunication : view.communicationProfile,
    ),
    selProfile: parseSelProfile(view.selProfile),
    assessment: parseAssessment(view.assessment),
  };
}

export function parseAssessment(input: unknown): FamilyLearningProfileViewV2Wire["assessment"] {
  if (!isObj(input) || !isStr(input.assessedAt)) return null;
  return isStr(input.startedAt)
    ? { assessedAt: input.assessedAt, startedAt: input.startedAt }
    : { assessedAt: input.assessedAt };
}

function parseSubdomainCoverage(raw: unknown): DiscoverySubdomainCoverage | null {
  if (
    !isObj(raw) ||
    !isOneOf(ELA_SUBDOMAIN_KEYS, raw.key) ||
    !isOneOf(COVERAGE_STATES, raw.state) ||
    !isOneOf(COVERAGE_REASONS, raw.reason) ||
    !isCount(raw.itemsIndependent) ||
    !isCount(raw.itemsNeeded)
  ) {
    return null;
  }
  return {
    key: raw.key,
    state: raw.state,
    reason: raw.reason,
    itemsIndependent: raw.itemsIndependent,
    itemsNeeded: raw.itemsNeeded,
  };
}

function parseAreaCoverage(raw: Record<string, unknown>, key: DiscoveryAreaKey): ParsedDiscoveryArea | null {
  if (
    !isOneOf(COVERAGE_STATES, raw.state) ||
    !isOneOf(COVERAGE_REASONS, raw.reason) ||
    !isCount(raw.itemsIndependent) ||
    !isCount(raw.itemsNeeded)
  ) {
    return null;
  }
  const area: ParsedDiscoveryArea = {
    key,
    state: raw.state,
    reason: raw.reason,
    itemsIndependent: raw.itemsIndependent,
    itemsNeeded: raw.itemsNeeded,
  };
  // Subdomains belong to ELA only, keyed (the first well-formed entry per
  // key wins). A malformed or missing subdomain stays absent here and the
  // model renders it as not reported ("Status unavailable") — never
  // replaced by its sibling.
  if (key === "ela" && Array.isArray(raw.subdomains)) {
    const subdomains: Partial<Record<ElaSubdomainKey, DiscoverySubdomainCoverage>> = {};
    for (const entry of raw.subdomains) {
      const sub = parseSubdomainCoverage(entry);
      if (sub && !subdomains[sub.key]) subdomains[sub.key] = sub;
    }
    area.subdomains = subdomains;
  }
  return area;
}

/**
 * Discovery coverage (contracts `DiscoveryBundleCoverage`, parsed into the
 * keyed `ParsedDiscoveryCoverage`). The envelope must be well formed or the
 * whole value is refused. Areas are kept only for the four Discovery keys,
 * once each (the first wins); anything else (science, social studies, a
 * duplicate, a malformed entry) is dropped with a console warning — never
 * rendered as a fifth area. A missing area stays absent here; the model
 * renders it as not reported ("Status unavailable").
 */
export function parseDiscoveryCoverage(input: unknown): ParsedDiscoveryCoverage | null {
  if (input === undefined || input === null) return null;
  if (
    !isObj(input) ||
    !Array.isArray(input.areas) ||
    !isStr(input.bundleId) ||
    !isStr(input.coverageBlueprintVersion) ||
    !isStr(input.coverageBlueprintHash) ||
    !isOneOf(DISCOVERY_BUNDLE_STATUSES, input.status) ||
    typeof input.resumable !== "boolean" ||
    !isCount(input.breaksTaken) ||
    (input.pausedAfterSection !== undefined && !isCount(input.pausedAfterSection)) ||
    !isOneOf(COVERAGE_BASES, input.basis) ||
    !isStr(input.evaluatedAt)
  ) {
    warnWire("ignoring a malformed Discovery coverage envelope");
    return null;
  }
  const areas: Partial<Record<DiscoveryAreaKey, ParsedDiscoveryArea>> = {};
  for (const raw of input.areas) {
    const key = isObj(raw) ? raw.key : undefined;
    if (!isObj(raw) || !isOneOf(DISCOVERY_AREA_KEYS, key)) {
      warnWire(`ignoring non-Discovery area ${wireKey(key)}`);
      continue;
    }
    if (areas[key]) {
      warnWire(`ignoring duplicate Discovery area ${wireKey(key)}`);
      continue;
    }
    const area = parseAreaCoverage(raw, key);
    if (!area) {
      warnWire(`ignoring malformed Discovery area ${wireKey(key)}`);
      continue;
    }
    areas[key] = area;
  }
  const coverage: ParsedDiscoveryCoverage = {
    bundleId: input.bundleId,
    coverageBlueprintVersion: input.coverageBlueprintVersion,
    coverageBlueprintHash: input.coverageBlueprintHash,
    status: input.status,
    resumable: input.resumable,
    breaksTaken: input.breaksTaken,
    basis: input.basis,
    areas,
    evaluatedAt: input.evaluatedAt,
  };
  if (isCount(input.pausedAfterSection)) coverage.pausedAfterSection = input.pausedAfterSection;
  return coverage;
}

function parsePlacementArea(raw: unknown): PlacementArea | null {
  if (
    !isObj(raw) ||
    !isOneOf(SUBJECT_IDS, raw.subject) ||
    !isOneOf(COVERAGE_STATES, raw.state) ||
    !isOneOf(PLACEMENT_AREA_REASONS, raw.reason) ||
    !(raw.placementSubjectKey === null || (isStr(raw.placementSubjectKey) && raw.placementSubjectKey.length > 0))
  ) {
    return null;
  }
  // The area must be the one the contracts assign the subject: a row naming
  // another area (science as Math, social studies as SEL) is malformed.
  const source = placementAreaSourceOf(raw.subject);
  if (raw.discoveryArea !== (source?.area ?? null) || raw.subdomain !== source?.subdomain) return null;
  const area: PlacementArea = {
    subject: raw.subject,
    discoveryArea: source?.area ?? null,
    state: raw.state,
    reason: raw.reason,
    placementSubjectKey: raw.placementSubjectKey,
  };
  if (source?.subdomain) area.subdomain = source.subdomain;
  return area;
}

/**
 * Placement areas (contracts `PlacementAreas`, family-learning-profile/2.1).
 * The envelope must be well formed and name the rule this client knows
 * (`placement-areas/1`), or the whole value is refused (null) and the model
 * derives what the server reported elsewhere. Rows are kept once per subject
 * (the first wins), in SUBJECT_IDS order; an unknown subject, a wrong area or
 * a malformed row is dropped with a console warning — never rendered, and
 * never replaced by a guess.
 */
export function parsePlacementAreas(input: unknown): PlacementAreas | null {
  if (input === undefined || input === null) return null;
  const bank = isObj(input) ? input.servedBank : undefined;
  if (
    !isObj(input) ||
    input.version !== PLACEMENT_AREAS_VERSION ||
    !Array.isArray(input.areas) ||
    !(bank === null || (isObj(bank) && isStr(bank.bankId) && isStr(bank.bankVersion)))
  ) {
    warnWire("ignoring a malformed placement-areas envelope");
    return null;
  }
  const bySubject = new Map<string, PlacementArea>();
  for (const raw of input.areas) {
    const area = parsePlacementArea(raw);
    const subject = isObj(raw) ? raw.subject : undefined;
    if (!area) {
      warnWire(`ignoring malformed placement area ${wireKey(subject)}`);
      continue;
    }
    if (bySubject.has(area.subject)) {
      warnWire(`ignoring duplicate placement area ${wireKey(subject)}`);
      continue;
    }
    bySubject.set(area.subject, area);
  }
  return {
    version: PLACEMENT_AREAS_VERSION,
    servedBank: bank === null ? null : { bankId: (bank as { bankId: string }).bankId, bankVersion: (bank as { bankVersion: string }).bankVersion },
    areas: SUBJECT_IDS.flatMap((s) => (bySubject.has(s) ? [bySubject.get(s)!] : [])),
  };
}

function parseDimension(raw: unknown): CommunicationDimension | null {
  if (
    !isObj(raw) ||
    !isOneOf(COMMUNICATION_DIMENSION_KEYS, raw.key) ||
    !isStr(raw.level) ||
    typeof raw.independent !== "boolean"
  ) {
    return null;
  }
  const dimension: CommunicationDimension = { key: raw.key, level: raw.level, independent: raw.independent };
  if (isStr(raw.note)) dimension.note = raw.note;
  return dimension;
}

/**
 * The MEASURED Speech section (2.0 `communicationProfile`). Requires a
 * declared measure and a dimensions list, so a 1.0 server's adult-reported
 * value on the same key ({expressiveForms, aacAvailable, bySetting, …})
 * parses to null. `gradeEquivalent` survives ONLY when the measure itself
 * declares that it yields one and the value names that same measure.
 */
export function parseCommunicationProfile(input: unknown): CommunicationProfile | null {
  if (!isObj(input) || !isObj(input.measure) || !Array.isArray(input.dimensions)) return null;
  const { measure, evidence } = input;
  if (
    !isStr(measure.id) ||
    !isStr(measure.version) ||
    !isOneOf(MEASURE_KINDS, measure.kind) ||
    !isStr(input.accessMode) ||
    !isObj(evidence) ||
    !isCount(evidence.taskCount) ||
    !Array.isArray(evidence.sources) ||
    !isStr(evidence.assessedAt)
  ) {
    return null;
  }
  const supports = stringList(input.supports);
  if (supports === null) return null;
  if (findAcademicKeyPaths(input).length > 0) {
    warnWire("refusing a Speech section that carries academic fields");
    return null;
  }
  const yieldsGradeEquivalent = measure.yieldsGradeEquivalent === true;
  const profile: CommunicationProfile = {
    measure: {
      id: measure.id,
      version: measure.version,
      kind: measure.kind,
      ...(yieldsGradeEquivalent ? { yieldsGradeEquivalent: true } : {}),
    },
    dimensions: input.dimensions.flatMap((d) => parseDimension(d) ?? []),
    accessMode: input.accessMode,
    supports,
    evidence: {
      taskCount: evidence.taskCount,
      sources: evidence.sources.filter((s): s is CommunicationProfile["evidence"]["sources"][number] =>
        isOneOf(COMMUNICATION_EVIDENCE_SOURCES, s),
      ),
      assessedAt: evidence.assessedAt,
    },
  };
  const ge = input.gradeEquivalent;
  if (yieldsGradeEquivalent && isObj(ge) && isStr(ge.value) && ge.measureId === measure.id) {
    profile.gradeEquivalent = { value: ge.value, measureId: measure.id };
  }
  return profile;
}

function parseSelSource(raw: unknown): SelSource | null {
  if (!isObj(raw) || !isOneOf(SEL_SOURCE_ROLES, raw.role) || !isOneOf(SEL_SETTINGS, raw.setting) || !isStr(raw.observedAt)) {
    return null;
  }
  return { role: raw.role, setting: raw.setting, observedAt: raw.observedAt };
}

function parseSelSkill(raw: unknown): SelSkill | null {
  if (!isObj(raw) || !isOneOf(SEL_SKILL_KEYS, raw.key)) return null;
  const skill: SelSkill = {
    key: raw.key,
    // Free text or "not yet described" — anything else (a number, a blank)
    // is never shown as a description.
    description: isStr(raw.description) && raw.description.trim() ? raw.description : null,
    sources: Array.isArray(raw.sources) ? raw.sources.flatMap((s) => parseSelSource(s) ?? []) : [],
  };
  if (isObj(raw.conflict) && Array.isArray(raw.conflict.entries)) {
    const entries = raw.conflict.entries.flatMap((e) =>
      isObj(e) && isOneOf(SEL_SOURCE_ROLES, e.role) && isOneOf(SEL_SETTINGS, e.setting) && isStr(e.description) && e.description.trim()
        ? [{ role: e.role, setting: e.setting, description: e.description }]
        : [],
    );
    // A conflict is two or more reports kept side by side, never averaged.
    if (entries.length >= 2) skill.conflict = { entries };
  }
  return skill;
}

/** The typed SEL section (2.0 `selProfile`): described, never scored. */
export function parseSelProfile(input: unknown): SelProfile | null {
  if (!isObj(input) || !Array.isArray(input.skills) || !isStr(input.observedAt)) return null;
  const strengths = stringList(input.strengths);
  const supports = stringList(input.supports);
  if (strengths === null || supports === null) return null;
  if (findAcademicKeyPaths(input).length > 0) {
    warnWire("refusing an SEL section that carries academic fields");
    return null;
  }
  const byKey = new Map<string, SelSkill>();
  for (const raw of input.skills) {
    const skill = parseSelSkill(raw);
    if (skill && !byKey.has(skill.key)) byKey.set(skill.key, skill);
  }
  const profile: SelProfile = {
    strengths,
    skills: SEL_SKILL_KEYS.flatMap((k) => byKey.get(k) ?? []),
    supports,
    observedAt: input.observedAt,
  };
  const tasks = input.learnerTaskEvidence;
  if (
    isObj(tasks) &&
    isCount(tasks.tasksResponded) &&
    isObj(tasks.bySkill) &&
    Object.values(tasks.bySkill).every(isCount)
  ) {
    profile.learnerTaskEvidence = {
      tasksResponded: tasks.tasksResponded,
      bySkill: { ...(tasks.bySkill as Record<string, number>) },
    };
  }
  return profile;
}

/** The adult-reported communication synthesis (HOW the learner communicates
 *  — never ability). */
export function parseReportedCommunication(input: unknown): ReportedCommunication | null {
  if (
    !isObj(input) ||
    !Array.isArray(input.expressiveForms) ||
    typeof input.aacAvailable !== "boolean" ||
    !Array.isArray(input.bySetting)
  ) {
    return null;
  }
  const reported: ReportedCommunication = {
    expressiveForms: input.expressiveForms.filter(isStr),
    aacAvailable: input.aacAvailable,
    bySetting: input.bySetting.flatMap((s) =>
      isObj(s) && isStr(s.setting) && Array.isArray(s.forms) && isOneOf(REPORTED_COMMUNICATION_SOURCE_ROLES, s.sourceRole)
        ? [{ setting: s.setting, forms: s.forms.filter(isStr), sourceRole: s.sourceRole }]
        : [],
    ),
  };
  if (isStr(input.receptiveNotes)) reported.receptiveNotes = input.receptiveNotes;
  if (isStr(input.languageOfInstruction)) reported.languageOfInstruction = input.languageOfInstruction;
  if (isStr(input.homeLanguage)) reported.homeLanguage = input.homeLanguage;
  return reported;
}
