/**
 * LessonInstructionContract (Devin mission Workstream 1; red-team review
 * Oct 2026 R02–R05).
 *
 * ONE versioned, digestable contract built BEFORE any content is selected,
 * that every serving path (authored, generated, preferred-fallback,
 * certified variant, resumed, offline/local) must prove conformity to.
 * It binds, in data:
 *
 *   - learner/tenant authorization scope, the approved profile revision
 *     and effective consent;
 *   - the exact curriculum authority/version/digest, unit, objective,
 *     standard and target grade — with the resolver's TRUTHFUL target
 *     status (validated / bridge_only / unresolved);
 *   - the target skill SEPARATELY from prerequisite/bridge skills;
 *   - the domain knowledge estimate, its uncertainty, sufficiency and
 *     freshness;
 *   - reading demand independently of subject knowledge and target grade;
 *   - the language of instruction separately from any language being
 *     taught;
 *   - essential access constraints, required accommodations, response
 *     modes and the scaffold policy;
 *   - the ordered teaching/bridge objectives, the independent-check,
 *     scoring and retention policy;
 *   - the required content sources and the qualification scope of the
 *     serving cell;
 *   - a content-addressed digest and decision provenance.
 *
 * Pure and deterministic: same inputs → same contract → same digest. The
 * clock is an input. No I/O. The services load the data; this module only
 * shapes and signs it.
 */
import { sha256Hex, stableStringify } from "@aivo/aivo-intelligence-contracts";
import { PROGRESSION_POLICY, type ProgressionPolicy } from "./progression-policy.js";
import type { ContractSupports, RequiredSupportCheck } from "./support-requirements.js";
import type {
  AccessPlan,
  CurriculumObjectiveBinding,
  CurriculumSourceAnchor,
  CurriculumSource,
  CurriculumTarget,
  CurriculumTargetRemediation,
  CurriculumTargetStatus,
  ResponseMode,
} from "./types.js";

/**
 * v2 (Profile Visibility & Recap pack, Oct 2026) adds `supports` — the
 * learner's required / recommended / learner-selected supports with their
 * authority and task validity. v1 contracts persisted before it stay valid:
 * readers treat an absent `supports` block as "not evaluated", never as
 * "no supports required".
 */
export const LESSON_INSTRUCTION_CONTRACT_VERSION = "lesson-instruction-contract/2" as const;
export type LessonInstructionContractVersion = "lesson-instruction-contract/1" | typeof LESSON_INSTRUCTION_CONTRACT_VERSION;

/* ------------------------------- Shapes -------------------------------- */

export interface ContractScope {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  /** @aivo/scoring canonical subject key, when resolvable. */
  subjectKey: string | null;
  mode: "lesson" | "homework";
  /** The exact approved learner_adaptive_profiles revision planning read. */
  profileRevisionId: string | null;
  profileVersion: number | null;
  /** "approved" when a governing revision exists; null = none on file. */
  profileReviewStatus: "approved" | null;
  /** Brain state (teach gate) identity the serve is authorized under. */
  brainStateId: string | null;
  brainVersion: number | null;
  brainApprovalStatus: string | null;
  /** Effective consent for adaptive processing; null = not evaluated here. */
  consentEffective: boolean | null;
}

export interface ContractCurriculum {
  authority: CurriculumSource | null;
  /** Resolver vocabulary of the source (teacher_uploaded_plan, …). */
  sourceType: string | null;
  curriculumVersionId: string | null;
  /** Content digest of the published curriculum snapshot, when known. */
  curriculumDigest: string | null;
  unitId: string | null;
  unitTitle: string | null;
  objectiveId: string | null;
  objectiveText: string | null;
  standardCodes: string[];
  framework: string | null;
  /** Enrolled grade, from the learner record / alignment. */
  enrolledGrade: string;
  /** The grade the objective is anchored to — never lowered by access. */
  targetGrade: string;
  /** Operational delivery band (≤ targetGrade); NOT the objective grade. */
  deliveryLevel: string;
  gradeTargetSource: string;
  /** Grade band the CARRIED objective actually belongs to. */
  objectiveGradeBand: string | null;
  targetStatus: CurriculumTargetStatus;
  remediation: CurriculumTargetRemediation | null;
  /** Which authority formed the immediate objective (planner provenance). */
  plannerTargetSource: string | null;
  /** Authorized modified-curriculum path, when one applies. */
  modifiedCurriculum: { grade: string; authorizedBy: string } | null;
  /**
   * BX06: how the bound skill relates to the class objective (bound /
   * bridge / unbound), with the objective itself as the destination. Present
   * only when the target carries a binding verdict — legacy contracts (and
   * their digests) are unchanged.
   */
  objectiveBinding?: CurriculumObjectiveBinding;
  /**
   * SG08: method/material lines the class source requires for the class
   * objective, verbatim and bounded. Present only when the target carries
   * some — contracts without them (and their digests) are unchanged; a
   * changed constraint is a different contract digest.
   */
  teacherConstraints?: string[];
  /** SG08: where the class objective sits in the class source. */
  sourceAnchor?: CurriculumSourceAnchor;
}

export interface ContractSkillRef {
  id: string;
  title: string;
  gradeBand: string;
  standardCode: string | null;
}

export interface ContractBridgeSkillRef extends ContractSkillRef {
  reason: string;
}

export interface ContractSkills {
  /** The skill the lesson is bound to — null when nothing was eligible. */
  targetSkill: ContractSkillRef | null;
  /**
   * Prerequisite / bridge skills taught on the way. When the curriculum
   * target status is `bridge_only`, the bound skill is ALSO listed here:
   * it is a bridge, not the target.
   */
  bridgeSkills: ContractBridgeSkillRef[];
}

export type KnowledgeEstimateState =
  | "measured"
  | "provisional"
  | "legacy_uncalibrated"
  | "not_assessed"
  | "not_applicable";

export interface ContractKnowledge {
  state: KnowledgeEstimateState;
  independentBand: string | null;
  supportedBand: string | null;
  instructionalBand: string | null;
  /** sufficient | provisional | insufficient | not_assessed | null. */
  sufficiency: string | null;
  assessedAt: string | null;
  /** Days since assessedAt at build time; null when unknown. */
  freshnessDays: number | null;
  /** 0–1 mastery estimate on the bound skill from durable evidence; null = none. */
  skillMasteryEstimate: number | null;
  skillMasteryObservations: number;
}

export interface ContractAccess {
  /** Reading load the served text must not exceed — independent of targetGrade. */
  readingDemand: string;
  languageComplexity: string;
  responseModes: ResponseMode[];
  audioSupport: boolean;
  visualSupport: AccessPlan["visualSupport"];
  choiceCount: number;
  stepSize: AccessPlan["stepSize"];
  examplesRequired: number;
  hintPolicy: AccessPlan["hintPolicy"];
  breakPolicy: AccessPlan["breakPolicy"];
  /** Accommodations the platform may NEVER fade (IEP/therapist/parent). */
  requiredAccommodations: string[];
  /** All active accommodation tokens on the brain state. */
  activeAccommodations: string[];
  scaffoldRung: number;
  scaffoldPolicy: "fadeable_instructional_scaffolds_only";
  /** Content-relevant access fingerprint (cache binding; no learner data). */
  accessPolicyFingerprint: string;
}

export interface ContractLanguage {
  /** Language the lesson is taught IN. */
  instructionLanguage: string;
  requestedInstructionLanguage: string | null;
  fallbackApplied: boolean;
  fallbackReason: string | null;
  /** Language being TAUGHT (world-language tutors), else null. */
  targetLanguage: string | null;
  /** instruction→target pair string used by cache binding. */
  languagePair: string;
}

export interface ContractObjective {
  order: number;
  kind: "bridge" | "target";
  skillId: string | null;
  text: string;
  gradeBand: string | null;
  standardCode: string | null;
  /** True iff independent mastery of this objective credits the target grade. */
  creditsTarget: boolean;
}

export interface ContractSequence {
  objectives: ContractObjective[];
  independentCheckPolicy: {
    minIndependentItems: number;
    /** Hinted, revealed or repeated items are supported evidence, never independent. */
    excludeHintedOrRevealed: true;
    requireNovelItems: true;
  };
  scoringPolicy: {
    scoringMode: "graded" | "gentle" | "unscored_reflective";
    /** gentle/unscored modes never produce academic mastery claims. */
    producesAcademicMastery: boolean;
    rubricVersion: string;
  };
  retentionPlan: { delayedCheckAfterDays: number };
  progressionPolicy: Pick<
    ProgressionPolicy,
    | "version"
    | "fadeMinCorrectRatio"
    | "fadeMinQualifyingSessions"
    | "fadeMinItemsPerSession"
    | "masteryScoreThreshold"
    | "masteryMinObservations"
  > & { approvalStatus: ProgressionPolicy["approval"]["status"] };
}

export interface ContractSources {
  /** True when authoritative material MUST ground the served words. */
  required: boolean;
  pinned: Array<{ sourceId: string; contentHash: string }>;
  /** Who may share content grounded in these sources. */
  authorizationScope: "global" | "tenant" | "classroom";
  qualification: {
    /** supported | evaluated-limited | unsupported | unknown. */
    cellState: string;
    cellRef: string | null;
  };
}

export interface ContractProvenance {
  plannerVersion: string;
  sequencerVersion: string | null;
  selectionReasonCodes: string[];
  scriptMode: string | null;
}

export interface LessonInstructionContract {
  contractVersion: LessonInstructionContractVersion;
  builtAt: string;
  scope: ContractScope;
  curriculum: ContractCurriculum;
  skills: ContractSkills;
  knowledge: ContractKnowledge;
  access: ContractAccess;
  language: ContractLanguage;
  sequence: ContractSequence;
  sources: ContractSources;
  provenance: ContractProvenance;
  /**
   * v2: the supports the task must honour (support-requirements/1). Null on
   * a v2 contract only when the caller had no governing-profile outcome to
   * evaluate (never for a prepare-built contract); absent on v1 contracts.
   */
  supports?: ContractSupports | null;
  /** sha256:<hex64> over every field above (stable key order). */
  digest: string;
}

/* ------------------------------- Inputs -------------------------------- */

export interface BuildLessonInstructionContractInput {
  /** ISO timestamp — supplied by the caller so the builder stays pure. */
  builtAt: string;
  scope: ContractScope;
  curriculum: {
    target: CurriculumTarget | null;
    enrolledGrade: string;
    targetGrade: string;
    deliveryLevel: string;
    gradeTargetSource: string;
    curriculumVersionId?: string | null;
    curriculumDigest?: string | null;
    unitId?: string | null;
    objectiveId?: string | null;
    sourceType?: string | null;
    plannerTargetSource?: string | null;
    modifiedCurriculum?: { grade: string; authorizedBy: string } | null;
    /**
     * Objective text when no CurriculumTarget is bound (homework: the
     * learner's confirmed assignment). Never upgrades the target status.
     */
    objectiveText?: string | null;
  };
  skills: {
    targetSkill: ContractSkillRef | null;
    bridgeSkills: ContractBridgeSkillRef[];
  };
  knowledge?: Partial<Omit<ContractKnowledge, "freshnessDays">> | null;
  access: {
    plan: AccessPlan;
    requiredAccommodations?: readonly string[];
    activeAccommodations?: readonly string[];
    scaffoldRung: number;
  };
  language: {
    instructionLanguage: string;
    requestedInstructionLanguage?: string | null;
    fallbackApplied?: boolean;
    fallbackReason?: string | null;
    targetLanguage?: string | null;
  };
  sequence: {
    scoringMode: ContractSequence["scoringPolicy"]["scoringMode"];
    rubricVersion?: string;
  };
  sources?: Partial<ContractSources> | null;
  provenance: ContractProvenance;
  policy?: ProgressionPolicy;
  /** v2: resolved supports (`resolveSupportRequirements`). */
  supports?: ContractSupports | null;
}

/* ------------------------------ Helpers -------------------------------- */

function daysBetween(fromIso: string | null, toIso: string): number | null {
  if (!fromIso) return null;
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.max(0, Math.floor((to - from) / 86_400_000));
}

/**
 * The content-relevant slice of an AccessPlan: every field that changes
 * the WORDS a lesson is written with. Break policy, session length and the
 * scaffold rung shape composition/runtime, not generated text, and are
 * deliberately excluded so they never fragment the cross-learner cache.
 * Carries no learner identity by construction.
 */
export function contentAccessFingerprint(plan: AccessPlan, requiredAccommodations: readonly string[] = []): string {
  const slice = {
    languageComplexity: plan.languageComplexity,
    readingDemand: plan.readingDemand,
    visualSupport: plan.visualSupport,
    audioSupport: plan.audioSupport,
    responseMode: plan.responseMode,
    choiceCount: plan.choiceCount,
    stepSize: plan.stepSize,
    examplesRequired: plan.examplesRequired,
    hintPolicy: plan.hintPolicy,
    requiredAccommodations: [...requiredAccommodations].sort(),
  };
  return `sha256:${sha256Hex(stableStringify(slice))}`;
}

export function lessonInstructionContractDigest(contract: Omit<LessonInstructionContract, "digest"> & { digest?: string }): string {
  const { digest: _ignored, ...body } = contract;
  return `sha256:${sha256Hex(stableStringify(body))}`;
}

/* ------------------------------- Builder ------------------------------- */

export function buildLessonInstructionContract(input: BuildLessonInstructionContractInput): LessonInstructionContract {
  const policy = input.policy ?? PROGRESSION_POLICY;
  const target = input.curriculum.target;
  const targetStatus: CurriculumTargetStatus = target?.targetStatus ?? "unresolved";

  const standardCodes = target?.standardCode ? [target.standardCode] : [];

  // Ordered objectives: bridges first, then the target. Under bridge_only
  // the bound skill IS a bridge — it appears once, as a bridge, and the
  // target slot records that no on-grade objective is bound.
  const bridgeSkills: ContractBridgeSkillRef[] = [...input.skills.bridgeSkills];
  const bound = input.skills.targetSkill;
  const binding = target?.objectiveBinding ?? null;
  if (bound && targetStatus === "bridge_only" && !bridgeSkills.some((b) => b.id === bound.id)) {
    bridgeSkills.unshift({
      ...bound,
      reason:
        binding?.state === "bridge"
          ? `prerequisite on the path to the class objective (${binding.destinationSkillId}); builds toward it, never credits it`
          : `below-target skill walk (grade ${bound.gradeBand} skill under a grade ${input.curriculum.targetGrade} target); no canonical on-grade objective pinned`,
    });
  }
  const objectives: ContractObjective[] = [];
  for (const b of bridgeSkills) {
    objectives.push({
      order: objectives.length,
      kind: "bridge",
      skillId: b.id,
      text: b.title,
      gradeBand: b.gradeBand,
      standardCode: b.standardCode,
      creditsTarget: false,
    });
  }
  if (bound && targetStatus === "validated") {
    objectives.push({
      order: objectives.length,
      kind: "target",
      skillId: bound.id,
      text: target?.lessonObjective ?? bound.title,
      gradeBand: target?.objectiveGradeBand ?? bound.gradeBand,
      standardCode: target?.standardCode ?? bound.standardCode,
      creditsTarget: target?.creditsTargetGrade ?? false,
    });
  }

  const requiredAccommodations = [...(input.access.requiredAccommodations ?? [])].sort();
  const activeAccommodations = [...(input.access.activeAccommodations ?? [])].sort();
  const plan = input.access.plan;

  const instructionLanguage = input.language.instructionLanguage;
  const targetLanguage = input.language.targetLanguage ?? null;
  const sources: ContractSources = {
    required: input.sources?.required ?? false,
    pinned: [...(input.sources?.pinned ?? [])].sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    authorizationScope: input.sources?.authorizationScope ?? "global",
    qualification: input.sources?.qualification ?? { cellState: "unknown", cellRef: null },
  };

  const knowledge = input.knowledge ?? null;
  const scoringMode = input.sequence.scoringMode;

  const body: Omit<LessonInstructionContract, "digest"> = {
    contractVersion: LESSON_INSTRUCTION_CONTRACT_VERSION,
    builtAt: input.builtAt,
    scope: { ...input.scope },
    curriculum: {
      authority: target?.curriculumSource ?? null,
      sourceType: input.curriculum.sourceType ?? null,
      curriculumVersionId: input.curriculum.curriculumVersionId ?? null,
      curriculumDigest: input.curriculum.curriculumDigest ?? null,
      unitId: input.curriculum.unitId ?? null,
      unitTitle: target?.unit ?? null,
      objectiveId: input.curriculum.objectiveId ?? null,
      objectiveText: target?.lessonObjective ?? input.curriculum.objectiveText ?? null,
      standardCodes,
      framework: target?.framework ?? null,
      enrolledGrade: input.curriculum.enrolledGrade,
      targetGrade: target?.targetGrade ?? input.curriculum.targetGrade,
      deliveryLevel: input.curriculum.deliveryLevel,
      gradeTargetSource: input.curriculum.gradeTargetSource,
      objectiveGradeBand: target?.objectiveGradeBand ?? null,
      targetStatus,
      remediation: target?.remediation ?? (target ? null : "pin_canonical_objective_or_sequence_on_grade_skill"),
      plannerTargetSource: input.curriculum.plannerTargetSource ?? null,
      modifiedCurriculum: input.curriculum.modifiedCurriculum ?? null,
      ...(binding ? { objectiveBinding: { ...binding, mappedSkillIds: [...binding.mappedSkillIds] } } : {}),
      ...(target?.teacherConstraints?.length ? { teacherConstraints: [...target.teacherConstraints] } : {}),
      ...(target?.sourceAnchor ? { sourceAnchor: { ...target.sourceAnchor } } : {}),
    },
    skills: { targetSkill: bound, bridgeSkills },
    knowledge: {
      state: knowledge?.state ?? "not_assessed",
      independentBand: knowledge?.independentBand ?? null,
      supportedBand: knowledge?.supportedBand ?? null,
      instructionalBand: knowledge?.instructionalBand ?? null,
      sufficiency: knowledge?.sufficiency ?? null,
      assessedAt: knowledge?.assessedAt ?? null,
      freshnessDays: daysBetween(knowledge?.assessedAt ?? null, input.builtAt),
      skillMasteryEstimate: knowledge?.skillMasteryEstimate ?? null,
      skillMasteryObservations: knowledge?.skillMasteryObservations ?? 0,
    },
    access: {
      readingDemand: plan.readingDemand,
      languageComplexity: plan.languageComplexity,
      responseModes: [plan.responseMode],
      audioSupport: plan.audioSupport,
      visualSupport: plan.visualSupport,
      choiceCount: plan.choiceCount,
      stepSize: plan.stepSize,
      examplesRequired: plan.examplesRequired,
      hintPolicy: plan.hintPolicy,
      breakPolicy: plan.breakPolicy,
      requiredAccommodations,
      activeAccommodations,
      scaffoldRung: input.access.scaffoldRung,
      scaffoldPolicy: "fadeable_instructional_scaffolds_only",
      accessPolicyFingerprint: contentAccessFingerprint(plan, requiredAccommodations),
    },
    language: {
      instructionLanguage,
      requestedInstructionLanguage: input.language.requestedInstructionLanguage ?? null,
      fallbackApplied: input.language.fallbackApplied ?? false,
      fallbackReason: input.language.fallbackReason ?? null,
      targetLanguage,
      languagePair: `${instructionLanguage}->${targetLanguage ?? "none"}`,
    },
    sequence: {
      objectives,
      independentCheckPolicy: {
        minIndependentItems: policy.fadeMinItemsPerSession,
        excludeHintedOrRevealed: true,
        requireNovelItems: true,
      },
      scoringPolicy: {
        scoringMode,
        producesAcademicMastery: scoringMode === "graded",
        rubricVersion: input.sequence.rubricVersion ?? "lesson-shell-score/1",
      },
      retentionPlan: { delayedCheckAfterDays: policy.retentionCheckAfterDays },
      progressionPolicy: {
        version: policy.version,
        fadeMinCorrectRatio: policy.fadeMinCorrectRatio,
        fadeMinQualifyingSessions: policy.fadeMinQualifyingSessions,
        fadeMinItemsPerSession: policy.fadeMinItemsPerSession,
        masteryScoreThreshold: policy.masteryScoreThreshold,
        masteryMinObservations: policy.masteryMinObservations,
        approvalStatus: policy.approval.status,
      },
    },
    sources,
    provenance: { ...input.provenance, selectionReasonCodes: [...input.provenance.selectionReasonCodes] },
    supports: input.supports ?? null,
  };
  return { ...body, digest: lessonInstructionContractDigest(body) };
}

/* ---------------------------- Conformance ------------------------------ */

export type ConformanceVerdict = "pass" | "fail" | "unresolved" | "not_applicable";

export interface ConformanceCheck {
  check:
    | "objective_binding"
    | "target_grade_credit"
    | "instruction_language"
    | "objective_equivalence"
    | "required_sources"
    | "reading_demand"
    | "required_support";
  verdict: ConformanceVerdict;
  note: string;
}

export interface LessonConformanceResult {
  contractVersion: LessonInstructionContractVersion;
  contractDigest: string;
  /** What the served content IS relative to the contract. */
  servedRole: "target" | "bridge" | "unbound";
  checks: ConformanceCheck[];
  /**
   * True when any CONTENT/OBJECTIVE check failed. `required_support` is
   * excluded: it is enforced by its own versioned policy
   * (support-conformance-policy/1) as a recoverable support state before
   * this check runs, never relabelled as an objective failure.
   */
  hardFailure: boolean;
  /** True when every check is pass or not_applicable. */
  fullyVerified: boolean;
}

export interface ServedLessonFacts {
  /** The served template's skill code (authored vocabulary or graph id). */
  skillCode: string;
  /**
   * The served template's declared skill-graph ids (BX01). When present,
   * objective binding also accepts a graph-id match, so an authored lesson
   * annotated with the planner's target skill is servedRole "target", not
   * "unbound".
   */
  graphSkillIds?: readonly string[] | null;
  /** Locale the served words are actually in. */
  locale: string;
  contentSource: string;
  /** Measured readability grade of the served text, when known. */
  measuredReadabilityGrade?: number | null;
  /** Source chunk ids the served artifact cites, when any. */
  citedSourceIds?: readonly string[];
  /** v2: the required-support verdict from `evaluateSupportReadiness`. */
  requiredSupport?: RequiredSupportCheck | null;
}

/** Normalize an authored/graph skill code for matching ("4.NF.A.1 — …" → "4.nf.a.1"). */
export function normalizeSkillCode(code: string): string {
  return code
    .split(/\s[—–-]\s/)[0]!
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

/** True when a served skill code names the given contract skill. */
export function skillCodeMatchesSkill(servedCode: string, skill: ContractSkillRef): boolean {
  const served = normalizeSkillCode(servedCode);
  if (!served) return false;
  const id = skill.id.toLowerCase();
  if (served === id) return true;
  if (id.endsWith(`.${served}`)) return true;
  const std = skill.standardCode ? normalizeSkillCode(skill.standardCode) : null;
  return std !== null && std === served;
}

/**
 * True when any of a template's declared skill-graph ids (BX01,
 * `LessonTemplate.graphSkillIds`) names the given contract skill. Graph ids
 * are exact identities, so this is id equality (case-insensitive) or the
 * skill's standard code — never the suffix heuristics display codes need.
 */
export function graphSkillIdsMatchSkill(
  graphSkillIds: readonly string[] | null | undefined,
  skill: ContractSkillRef,
): boolean {
  if (!graphSkillIds || graphSkillIds.length === 0) return false;
  const id = canonicalGraphSkillId(skill.id);
  const std = skill.standardCode ? normalizeSkillCode(skill.standardCode) : null;
  return graphSkillIds.some((g) => {
    const gid = canonicalGraphSkillId(g);
    if (!gid) return false;
    return gid === id || (std !== null && normalizeSkillCode(g) === std);
  });
}

/**
 * One spelling for a graph skill id: lower case, and a hyphen in the FIRST
 * segment read as the namespace dot (`ccss-math.1.NBT.A.1` is the catalogue's
 * `ccss.math.1.nbt.a.1`). The same rule the curriculum work order uses
 * (`scripts/curriculum/k12-7-delivery.mjs` normalizeSkillId). Without it, 32
 * studio-practice lessons authored against the hyphenated spelling were never
 * picked as their objective's targeted practice. Ids whose first segment has
 * no hyphen (`aivo.art.k.mix-two-primaries`) are unchanged.
 */
export function canonicalGraphSkillId(id: string): string {
  return id.trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");
}

/**
 * How far above the contract's reading demand the served lesson's measured
 * Flesch-Kincaid grade may sit before `reading_demand` fails. Exported so a
 * caller that shapes the lesson before the check (the prepare route's studio
 * guard) uses the same line the check draws.
 */
export const READING_DEMAND_TOLERANCE_GRADES = 1;

function gradeNumber(band: string | null): number | null {
  if (!band) return null;
  const lower = band.trim().toLowerCase();
  if (lower === "k" || lower === "pre_k" || lower === "pre-k") return 0;
  const m = lower.match(/^(\d{1,2})(?:-(\d{1,2}))?$/);
  if (!m) return null;
  return Number(m[2] ?? m[1]);
}

/**
 * BX06: the remediations resolveCurriculumTarget sets ONLY when a class
 * objective is unbound from the walk (see resolveDetachedTarget). These are
 * the sole unresolved targets whose walked-skill serve is honest practice.
 */
const BX06_UNBOUND_REMEDIATIONS: ReadonlySet<CurriculumTargetRemediation> = new Set<CurriculumTargetRemediation>([
  "map_objective_to_graph_skill",
  "objective_skill_not_on_learner_path",
]);

export function checkLessonConformance(
  contract: LessonInstructionContract,
  served: ServedLessonFacts,
): LessonConformanceResult {
  const checks: ConformanceCheck[] = [];
  let servedRole: LessonConformanceResult["servedRole"] = "unbound";

  const target = contract.skills.targetSkill;
  if (!target) {
    checks.push({
      check: "objective_binding",
      verdict: "unresolved",
      note: "the contract binds no target skill; the served content cannot be verified against an objective",
    });
  } else if (
    contract.curriculum.targetStatus === "validated" &&
    (skillCodeMatchesSkill(served.skillCode, target) || graphSkillIdsMatchSkill(served.graphSkillIds, target))
  ) {
    servedRole = "target";
    checks.push({ check: "objective_binding", verdict: "pass", note: `served skill ${served.skillCode} is the bound target ${target.id}` });
  } else {
    const bridge = contract.skills.bridgeSkills.find(
      (b) => skillCodeMatchesSkill(served.skillCode, b) || graphSkillIdsMatchSkill(served.graphSkillIds, b),
    );
    if (bridge) {
      servedRole = "bridge";
      checks.push({ check: "objective_binding", verdict: "pass", note: `served skill ${served.skillCode} is the bridge ${bridge.id} (${bridge.reason})` });
    } else if (
      contract.curriculum.targetStatus === "unresolved" &&
      contract.curriculum.objectiveBinding?.state === "unbound" &&
      contract.curriculum.remediation !== null &&
      BX06_UNBOUND_REMEDIATIONS.has(contract.curriculum.remediation) &&
      (skillCodeMatchesSkill(served.skillCode, target) || graphSkillIdsMatchSkill(served.graphSkillIds, target))
    ) {
      // BX06: the served content teaches the walked skill, and the ONLY
      // reason no validated objective is bound is that the class objective
      // did not steer (a teacher objective with no steering skill, or one
      // whose skill is not on the learner's path). Not a mismatch — an
      // UNRESOLVED binding: the serve is practice and claims nothing
      // (servedRole stays unbound). Every other unresolved target (an
      // unauthorized above-grade overshoot, an unresolvable grade band, …)
      // keeps the `fail` verdict below, so the R02 enforce gate still refuses.
      checks.push({
        check: "objective_binding",
        verdict: "unresolved",
        note: `served skill ${served.skillCode} is the walked skill ${target.id}, but no validated objective is bound (${contract.curriculum.remediation ?? "unresolved target"})`,
      });
    } else {
      checks.push({
        check: "objective_binding",
        verdict: "fail",
        note: `served skill ${served.skillCode} matches neither the bound target ${target.id} nor a bridge skill`,
      });
    }
  }

  if (servedRole === "target" && contract.curriculum.targetStatus === "validated") {
    checks.push({ check: "target_grade_credit", verdict: "pass", note: `independent mastery credits grade ${contract.curriculum.targetGrade}` });
  } else if (servedRole === "bridge") {
    checks.push({
      check: "target_grade_credit",
      verdict: "not_applicable",
      note: `bridge instruction: no credit toward the grade-${contract.curriculum.targetGrade} objective; adults must see it labelled as a bridge`,
    });
  } else {
    checks.push({ check: "target_grade_credit", verdict: "unresolved", note: "no validated target is bound to the served content" });
  }

  const servedLocale = served.locale.trim().toLowerCase();
  const wantLocale = contract.language.instructionLanguage.trim().toLowerCase();
  checks.push(
    servedLocale === wantLocale
      ? { check: "instruction_language", verdict: "pass", note: `served in ${servedLocale}` }
      : { check: "instruction_language", verdict: "fail", note: `served in ${servedLocale}; the contract's instruction language is ${wantLocale}` },
  );

  if (contract.curriculum.objectiveId || contract.curriculum.curriculumVersionId) {
    checks.push({
      check: "objective_equivalence",
      verdict: "unresolved",
      note: "a canonical published objective is bound; conceptual equivalence of the served words requires an evaluator or qualified reviewer — a skill-code match is not equivalence",
    });
  } else {
    checks.push({ check: "objective_equivalence", verdict: "not_applicable", note: "no canonical published objective is bound (AIVO-default graph objective)" });
  }

  if (contract.sources.required) {
    const cited = new Set(served.citedSourceIds ?? []);
    const pinned = contract.sources.pinned.map((p) => p.sourceId);
    if (pinned.length === 0) {
      checks.push({ check: "required_sources", verdict: "fail", note: "authoritative sources are required but none were pinned to this serve" });
    } else if (!pinned.some((id) => cited.has(id))) {
      checks.push({ check: "required_sources", verdict: "unresolved", note: "sources were pinned but the served artifact cites none of them" });
    } else {
      checks.push({ check: "required_sources", verdict: "pass", note: "served artifact cites pinned authoritative sources" });
    }
  } else {
    checks.push({ check: "required_sources", verdict: "not_applicable", note: "no authoritative source material is required for this cell" });
  }

  const demand = gradeNumber(contract.access.readingDemand);
  const measured = served.measuredReadabilityGrade ?? null;
  if (demand === null || measured === null) {
    checks.push({ check: "reading_demand", verdict: "unresolved", note: "served readability was not measured; reading demand unverified" });
  } else if (measured <= demand + READING_DEMAND_TOLERANCE_GRADES) {
    checks.push({ check: "reading_demand", verdict: "pass", note: `measured FK grade ${measured.toFixed(1)} within tolerance of demand ${contract.access.readingDemand}` });
  } else {
    checks.push({ check: "reading_demand", verdict: "fail", note: `measured FK grade ${measured.toFixed(1)} exceeds reading demand ${contract.access.readingDemand}` });
  }

  if (served.requiredSupport) {
    checks.push({ check: "required_support", verdict: served.requiredSupport.verdict, note: served.requiredSupport.note });
  }

  const hardFailure = checks.some((c) => c.verdict === "fail" && c.check !== "required_support");
  const fullyVerified = checks.every((c) => c.verdict === "pass" || c.verdict === "not_applicable");
  return {
    contractVersion: contract.contractVersion,
    contractDigest: contract.digest,
    servedRole,
    checks,
    hardFailure,
    fullyVerified,
  };
}
