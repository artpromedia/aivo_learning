/**
 * family-learning-profile/2.0 — additive wire types for the four-area Learning Profile (design D01).
 * Every new field is optional on the wire, so 1.0 consumers keep working. Session A owns this file.
 * Nothing here derives a level: these are server facts plus structural guards.
 */
import type { FamilyAcademicPlacement, FamilyLearningProfileView } from "./family-learning-profile";

export const FAMILY_VIEW_VERSION_V2 = "family-learning-profile/2.0" as const;

export type DiscoveryAreaKey = "math" | "ela" | "speech" | "sel";
/** The only four Discovery baseline areas, in display order. Extending this is a product decision, not a fix. */
export const DISCOVERY_AREA_ORDER: readonly DiscoveryAreaKey[] = ["math", "ela", "speech", "sel"];
export function isDiscoveryAreaKey(key: string): key is DiscoveryAreaKey {
  return (DISCOVERY_AREA_ORDER as readonly string[]).includes(key);
}

export type CoverageState =
  | "not_started"
  | "assessing"
  | "sufficient"
  | "provisional"
  | "insufficient"
  | "inaccessible"
  | "unsupported"
  | "deferred";
const COVERAGE_STATES: readonly CoverageState[] = ["not_started", "assessing", "sufficient", "provisional", "insufficient", "inaccessible", "unsupported", "deferred"];
export function isCoverageState(v: unknown): v is CoverageState {
  return typeof v === "string" && (COVERAGE_STATES as readonly string[]).includes(v);
}

export type ElaSubdomainKey = "reading" | "writing";
export interface DiscoverySubdomain { key: ElaSubdomainKey; state: CoverageState; itemsIndependent: number; itemsNeeded: number; }
export interface DiscoveryArea { key: DiscoveryAreaKey; state: CoverageState; detail?: string; subdomains?: DiscoverySubdomain[]; }
export interface DiscoveryBundle {
  bundleId: string;
  blueprintVersion: string;
  status: "not_started" | "in_progress" | "paused" | "complete";
  pausedAfterSection?: number;
  resumable: boolean;
  breaksTaken: number;
  /** Exactly four entries expected; the model tolerates fewer (renders not_started) and drops extras with a warning. */
  areas: DiscoveryArea[];
}

/** P02: a calibrated-scale contract. A point renders only when this exists (test_only or approved production). */
export interface CalibrationArtifact { artifactId: string; scope: "test_only" | "production"; approvedAt?: string; }
export interface PlacementEstimate { uncertainty?: number; independentCount: number; supportedCount: number; evidenceCount: number; }
/** Staleness is a server policy decision, never a client date calculation. */
export interface EvidenceQuality { stale: boolean; staleSince?: string; assessedAt?: string; assessedAtLabel?: string; }
export interface SupportedEvidence { condition: string; }

export interface FamilyAcademicPlacementV2 extends FamilyAcademicPlacement {
  estimate?: PlacementEstimate;
  calibrationArtifact?: CalibrationArtifact;
  evidence?: EvidenceQuality;
  supportedEvidence?: SupportedEvidence;
  /** Optional server-authored sentence for "How Aivo uses this" (P04). Catalog fallback otherwise. */
  howUsed?: string;
}

export type CommunicationDimensionKey = "receptive" | "expressive" | "classroom_demands" | "speech_sounds";
export interface CommunicationDimension { key: CommunicationDimensionKey; level: string; note?: string; independent: boolean; }
export interface CommunicationProfile {
  measure: { id: string; version: string; kind: "criterion_referenced" | "dynamic" | "norm_referenced" };
  dimensions: CommunicationDimension[];
  accessMode: string;
  supports: string[];
  evidence: { taskCount: number; sources: Array<"learner" | "slp" | "teacher" | "caregiver">; assessedAt: string; assessedAtLabel?: string };
  /** Rendered only when present AND the measure is one that legitimately yields it. Design shows none. */
  gradeEquivalent?: { value: string; measureId: string };
  howUsed?: string;
}

export type SELSkillKey = "emotional_awareness" | "regulation" | "social_interaction";
export type SELRole = "learner" | "caregiver" | "teacher" | "therapist";
export type SELSetting = "discovery" | "home" | "class" | "clinic";
export interface SELSource { role: SELRole; setting: SELSetting; observedAt: string; observedAtLabel?: string; }
export interface SELSkill {
  key: SELSkillKey;
  /** Free text or null = "Not yet described". Never a number. */
  description: string | null;
  sources: SELSource[];
  /** Both entries are kept and shown side by side. Never averaged, never resolved client-side. */
  conflict?: { entries: Array<{ role: SELRole; setting: SELSetting; description: string }> };
}
export interface SELProfile {
  strengths: string[];
  skills: SELSkill[];
  supports: string[];
  observedAt: string;
  pendingSources?: { roles: SELRole[]; invitedAt: string; invitedAtLabel?: string };
  howUsed?: string;
}

/* Compile-time guard: Speech/SEL sections can never carry academic fields. Fails typecheck if someone adds one. */
type AcademicKeys = "exactGradeEquivalent" | "bandLabel" | "currentIndependentLevel" | "currentSupportedLevel" | "targetGrade" | "gradeLevel" | "score" | "percentile";
type AssertNoAcademicKeys<T> = Extract<keyof T, AcademicKeys> extends never ? true : never;
export const _communicationProfileHasNoAcademicKeys: AssertNoAcademicKeys<CommunicationProfile> = true;
export const _selProfileHasNoAcademicKeys: AssertNoAcademicKeys<SELProfile> = true;

export interface FamilyLearningProfileViewV2
  extends Omit<FamilyLearningProfileView, "familyViewVersion" | "communicationProfile" | "academicPlacements"> {
  familyViewVersion: FamilyLearningProfileView["familyViewVersion"] | typeof FAMILY_VIEW_VERSION_V2;
  academicPlacements: FamilyAcademicPlacementV2[];
  /** P03: assessment date persisted separately from the revision's effectiveAt. */
  assessment?: { assessedAt: string; assessedRangeLabel?: string } | null;
  discovery?: DiscoveryBundle | null;
  communicationProfile?: CommunicationProfile | null;
  selProfile?: SELProfile | null;
}

/* ---- Structural parsers: 1.0 servers may send `communicationProfile: unknown`; never trust shape blindly. ---- */
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function parseCommunicationProfile(input: unknown): CommunicationProfile | null {
  if (!isObj(input) || !isObj(input.measure) || !Array.isArray(input.dimensions) || typeof input.accessMode !== "string" || !isObj(input.evidence)) return null;
  const dimensions = input.dimensions.filter((d): d is CommunicationDimension => isObj(d) && typeof d.key === "string" && typeof d.level === "string");
  const ev = input.evidence;
  const ge = isObj(input.gradeEquivalent) && typeof input.gradeEquivalent.value === "string" && typeof input.gradeEquivalent.measureId === "string"
    ? { value: input.gradeEquivalent.value, measureId: input.gradeEquivalent.measureId }
    : undefined;
  return {
    measure: input.measure as CommunicationProfile["measure"],
    dimensions,
    accessMode: input.accessMode,
    supports: strArr(input.supports),
    evidence: { taskCount: Number(ev.taskCount) || 0, sources: strArr(ev.sources) as CommunicationProfile["evidence"]["sources"], assessedAt: String(ev.assessedAt ?? ""), assessedAtLabel: typeof ev.assessedAtLabel === "string" ? ev.assessedAtLabel : undefined },
    gradeEquivalent: ge,
    howUsed: typeof input.howUsed === "string" ? input.howUsed : undefined,
  };
}

export function parseSELProfile(input: unknown): SELProfile | null {
  if (!isObj(input) || !Array.isArray(input.skills)) return null;
  const skills = input.skills.filter((s): s is SELSkill => isObj(s) && typeof s.key === "string" && Array.isArray(s.sources));
  return {
    strengths: strArr(input.strengths),
    skills: skills.map((s) => ({ ...s, description: typeof s.description === "string" && s.description.trim() ? s.description : null })),
    supports: strArr(input.supports),
    observedAt: String(input.observedAt ?? ""),
    pendingSources: isObj(input.pendingSources) ? (input.pendingSources as SELProfile["pendingSources"]) : undefined,
    howUsed: typeof input.howUsed === "string" ? input.howUsed : undefined,
  };
}

export function parseDiscoveryBundle(input: unknown): DiscoveryBundle | null {
  if (!isObj(input) || !Array.isArray(input.areas)) return null;
  const areas = input.areas.filter((a): a is DiscoveryArea => isObj(a) && typeof a.key === "string" && isCoverageState(a.state));
  return {
    bundleId: String(input.bundleId ?? ""),
    blueprintVersion: String(input.blueprintVersion ?? ""),
    status: (["not_started", "in_progress", "paused", "complete"] as const).includes(input.status as never) ? (input.status as DiscoveryBundle["status"]) : "not_started",
    pausedAfterSection: typeof input.pausedAfterSection === "number" ? input.pausedAfterSection : undefined,
    resumable: input.resumable === true,
    breaksTaken: Number(input.breaksTaken) || 0,
    areas,
  };
}

/** Normalize any served view (1.0 or 2.0) into the typed 2.0 shape the components consume. */
export function toV2(view: FamilyLearningProfileView): FamilyLearningProfileViewV2 {
  const raw = view as unknown as Record<string, unknown>;
  return {
    ...(view as unknown as Omit<FamilyLearningProfileViewV2, "communicationProfile" | "selProfile" | "discovery" | "assessment">),
    academicPlacements: (view.academicPlacements ?? []) as FamilyAcademicPlacementV2[],
    assessment: isObj(raw.assessment) && typeof raw.assessment.assessedAt === "string" ? (raw.assessment as FamilyLearningProfileViewV2["assessment"]) : null,
    discovery: parseDiscoveryBundle(raw.discovery),
    communicationProfile: parseCommunicationProfile(raw.communicationProfile),
    selProfile: parseSELProfile(raw.selProfile),
  };
}
