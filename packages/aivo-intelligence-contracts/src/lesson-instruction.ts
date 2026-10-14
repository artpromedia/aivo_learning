import { sha256Hex, stableStringify } from "./mastery-observation.js";
import { isPurposeActive, type PurposeGrant } from "./privacy.js";
import type { SubjectInstructionalContext } from "./instructional-context.js";

export const LESSON_INSTRUCTION_CONTRACT_VERSION = "lesson-instruction/1" as const;

export interface LessonInstructionScope {
  profileRevision: { id: string; version: number };
  consent: PurposeGrant & { id: string; subjectId: string; tenantId: string; granted: boolean; revokedAt: string | null };
  curriculum: {
    authority: string; versionId: string; digest: string; unitId: string; objectiveId: string;
    standardCodes: string[];
    path: "enrolled" | "authorized_modified";
    authorization: { id: string; actorId: string; kind: "iep" | "teacher" | "parent"; reason: string } | null;
  };
  instructionLanguage: string;
  targetLanguage: string | null;
  domain: {
    academic?: SubjectInstructionalContext["academic"];
    state: SubjectInstructionalContext["academic"]["state"];
    estimate: number | null; uncertainty: number | null;
    sufficiency: SubjectInstructionalContext["academic"]["sufficiency"];
    observedAt: string | null; freshness: "fresh" | "stale" | "unknown";
    evidenceIds: string[];
  };
  requiredSources: { id: string; digest: string; authority: string }[];
  qualification: { scope: string; status: "unqualified" | "qualified"; evidenceId: string | null };
  decidedAt: string;
}

/** Authoritative plan, not a second profile or curriculum store. */
export interface LessonInstructionContract {
  contractVersion: typeof LESSON_INSTRUCTION_CONTRACT_VERSION;
  digest: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  scope: LessonInstructionScope;
  target: { grade: string; skillId: string; objective: string; standardCode: string };
  access: {
    readingDemand: string; languageComplexity: string; responseModes: string[];
    accommodations: string[]; essentialConstraints: Record<string, unknown>;
  };
  scaffold: { policy: string; rung: number; temporarySupportsOnly: true };
  objectives: { role: "bridge" | "target"; skillId: string; objective: string; targetCredit: boolean }[];
  independentChecks: { objectiveId: string; skillId: string; required: true; supportsAllowed: false }[];
  measurement: { policy: string; separateSupportedEvidence: true; bridgeEarnsTargetCredit: false };
  retention: { policy: string; dueAt: string | null; state: "scheduled" | "not_scheduled" };
  provenance: { plannerVersion: string; reasonCodes: string[]; evidenceIds: string[] };
}

export interface InstructionContractUnresolved {
  code: "instruction_contract_unresolved";
  reasons: string[];
  remediation: string;
}

export function lessonInstructionDigest(contract: Omit<LessonInstructionContract, "digest"> & { digest?: string }): string {
  const { digest: _digest, ...body } = contract;
  return `sha256:${sha256Hex(stableStringify(body))}`;
}

/** Content identity excludes private authorization/learner data, never instructional constraints. */
export function contentInstructionKey(c: LessonInstructionContract): string {
  const { authorization: _authorization, ...curriculum } = c.scope.curriculum;
  return `sha256:${sha256Hex(stableStringify({ version: c.contractVersion, tutor: c.tutorSlug, subject: c.subject,
    curriculum, target: c.target, access: c.access, scaffold: c.scaffold,
    objectives: c.objectives, checks: c.independentChecks, measurement: c.measurement,
    instructionLanguage: c.scope.instructionLanguage, targetLanguage: c.scope.targetLanguage,
    sources: c.scope.requiredSources, qualification: c.scope.qualification }))}`;
}

export type LessonInstructionReceipt = Pick<LessonInstructionContract, "contractVersion" | "digest" | "target" | "objectives">;

export function instructionReceipt(c: LessonInstructionContract): LessonInstructionReceipt {
  return { contractVersion: c.contractVersion, digest: c.digest, target: c.target, objectives: c.objectives };
}

export function instructionContractIssues(contract: LessonInstructionContract, at?: string): string[] {
  try { return collectInstructionContractIssues(contract, at ?? contract.scope.decidedAt); }
  catch { return ["malformed_contract"]; }
}

function collectInstructionContractIssues(contract: LessonInstructionContract, at: string): string[] {
  const issues: string[] = [];
  const { scope, target } = contract;
  if (contract.contractVersion !== LESSON_INSTRUCTION_CONTRACT_VERSION) issues.push("unsupported_version");
  if (contract.digest !== lessonInstructionDigest(contract)) issues.push("digest_mismatch");
  if (!contract.tenantId || !contract.learnerId || !contract.subject || !contract.tutorSlug) issues.push("identity_missing");
  if (!scope.profileRevision.id || scope.profileRevision.version < 1) issues.push("approved_profile_missing");
  if (scope.consent.tenantId !== contract.tenantId || scope.consent.subjectId !== contract.learnerId ||
    !scope.consent.id || !scope.consent.granted || scope.consent.revokedAt ||
    scope.consent.purpose !== "runtime-personalization" || !Number.isFinite(Date.parse(at)) ||
    !Number.isFinite(Date.parse(scope.consent.effectiveFrom)) ||
    (scope.consent.effectiveUntil !== undefined && !Number.isFinite(Date.parse(scope.consent.effectiveUntil))) ||
    !isPurposeActive(scope.consent, at)) issues.push("effective_consent_missing");
  const c = scope.curriculum;
  if (![c.authority, c.versionId, c.digest, c.unitId, c.objectiveId, target.grade, target.skillId, target.objective, target.standardCode].every(Boolean)) issues.push("curriculum_identity_incomplete");
  if (c.path === "authorized_modified" && (!c.authorization?.id || !c.authorization.actorId || !c.authorization.reason)) issues.push("modified_authorization_missing");
  if (c.path === "enrolled" && c.authorization !== null) issues.push("modified_path_mismatch");
  if (!c.standardCodes.includes(target.standardCode)) issues.push("target_standard_mismatch");
  if (!scope.instructionLanguage || !contract.access.readingDemand || !contract.access.responseModes.length) issues.push("access_identity_incomplete");
  if (contract.tutorSlug === "lingua" && !scope.targetLanguage) issues.push("language_being_taught_missing");
  if (!scope.requiredSources.length || scope.requiredSources.some(s => !s.id || !s.digest || !s.authority)) issues.push("required_sources_missing");
  if (scope.qualification.status === "qualified" && !scope.qualification.evidenceId) issues.push("qualification_evidence_missing");
  if (!contract.measurement.separateSupportedEvidence || contract.measurement.bridgeEarnsTargetCredit ||
    !contract.scaffold.temporarySupportsOnly) issues.push("measurement_policy_invalid");
  const targets = contract.objectives.filter(o => o.role === "target");
  if (targets.length !== 1 || targets[0]?.skillId !== target.skillId || targets[0]?.objective !== target.objective || !targets[0]?.targetCredit ||
    contract.objectives.at(-1)?.role !== "target") issues.push("target_objective_mismatch");
  if (contract.objectives.some(o => o.role === "bridge" && (o.targetCredit || o.skillId === target.skillId))) issues.push("bridge_target_credit");
  if (!contract.independentChecks.some(c => c.skillId === target.skillId && c.objectiveId === scope.curriculum.objectiveId && !c.supportsAllowed)) issues.push("independent_check_missing");
  return issues;
}

export function matchesInstructionScope(contract: LessonInstructionContract, scope: {
  tenantId: string; learnerId: string; profileRevisionId: string; profileRevisionVersion: number; consentId: string;
}, at: string): boolean {
  return !!contract?.scope?.profileRevision && !!contract.scope.consent && contract.tenantId === scope.tenantId && contract.learnerId === scope.learnerId &&
    contract.scope.profileRevision.id === scope.profileRevisionId && contract.scope.consent.id === scope.consentId &&
    contract.scope.profileRevision.version === scope.profileRevisionVersion &&
    instructionContractIssues(contract, at).length === 0;
}
