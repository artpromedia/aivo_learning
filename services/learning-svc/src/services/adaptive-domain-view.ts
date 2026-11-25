/**
 * Adult-facing adaptive read models (Workstream 8 D / F / Admin 2).
 *
 * Pure builders over rows the routes load: the latest instruction contract,
 * immutable mastery-evidence rows, the canonical per-skill evidence state,
 * the approved revision's academic context, explainability events and the
 * session ledger. Every value carries what it IS (measured / provisional /
 * not assessed) and nothing is inferred across domains: a domain with no
 * evidence says so. No clock inside — `now` is an input.
 *
 * Design invariants (HANDOFF §4): no single ability label, no mental age,
 * no mastery percentage; the only bar is an evidence-VOLUME meter; exact
 * grade equivalents render only with an approved scale artifact (none is
 * pinned today — grade-precision), so `exactGradeEquivalent.shown` is false
 * with the reason.
 */
import { reserveProvenanceOf, type ReserveProvenance } from "./lesson-reserve-provenance.js";
import {
  PROGRESSION_POLICY,
  type LessonConformanceResult,
  type LessonInstructionContract,
  type ProgressionPolicy,
} from "@aivo/pedagogy";
import type { SkillEvidenceState } from "./skill-evidence-state.js";
import { foundationBridgeDescriptor } from "./foundation-plan.js";
import { NO_CATALOGUE_FIELDS, type SkillCatalogue, type SkillCatalogueFields, type SkillCatalogueState } from "./skill-catalogue.js";

export type EvidenceClass = "measured" | "reported" | "inferred" | "provisional" | "not_assessed";

/* -------------------- R6 · external-evidence provenance ------------------ */

/**
 * The ONE server-side provenance classifier for external evidence (R6).
 *
 * A governed, VERIFIED external measurement — instrument + measurement date
 * + a governed/verified flag all present — is `measured` with basis
 * `external` (e.g. a governed SLP record). A raw uploaded clinical report
 * with none of those anchors is `reported`. The platform never upgrades a
 * document by where it was uploaded: the class comes only from what the
 * record itself carries.
 */
export interface ExternalEvidenceLike {
  /** The measuring instrument (e.g. "slp_record", a named scale); absent on raw uploads. */
  instrument: string | null;
  /** When the measurement was taken; absent on raw uploads. */
  measuredAt: string | null;
  /** The record is governed + verified (served through the governed source). */
  verified: boolean;
}

export interface ExternalEvidenceClass {
  evidenceClass: EvidenceClass;
  basis: "external" | "external_report";
  instrument: string | null;
  measuredAt: string | null;
}

export function classifyExternalEvidence(e: ExternalEvidenceLike): ExternalEvidenceClass {
  const measured = e.verified && e.instrument != null && e.measuredAt != null;
  return {
    evidenceClass: measured ? "measured" : "reported",
    basis: measured ? "external" : "external_report",
    instrument: e.instrument,
    measuredAt: e.measuredAt,
  };
}

export type SixState =
  | "mastered_independent"
  | "mastered_with_support"
  | "emerging"
  | "prerequisite_gap"
  | "access_barrier"
  | "not_assessed";

export interface MasteryEvidenceRowLike {
  id: string;
  skillId: string;
  standardCode: string | null;
  outcome: string;
  attempted: number;
  correct: number;
  hintsUsed: number | null;
  supportLevel: number | null;
  inputMode: string | null;
  lessonSessionId: string;
  createdAt: string | null;
  modelVersion: string | null;
  sourceSurface?: string | null;
}

export interface SessionRowLike {
  id: string;
  completedAt: string | null;
  startedAt: string | null;
  contentSource: string | null;
  fallbackReason: string | null;
  /** lesson_sessions.quality_gate_result jsonb (contract + conformance nested). */
  qualityGateResult: Record<string, unknown> | null;
}

export interface ExplanationRowLike {
  id: string;
  decision: string;
  reason?: string | null;
  parentFacingSummary: string;
  teacherFacingSummary: string;
  learnerFacingSummary: string;
  confidence: number | null;
  createdAt: string | null;
  lessonSessionId: string | null;
}

export interface LatestPlanLike {
  lessonSessionId: string;
  createdAt: string | null;
  contract: LessonInstructionContract | null;
  conformance: LessonConformanceResult | null;
  targetStandard: Record<string, unknown> | null;
  contentSource: string | null;
  /** abc-design §C: the persisted `foundation-plan@v1` output, when the
   *  plan row carries one. */
  foundationPlan?: import("./foundation-plan.js").FoundationPlan | null;
}

export interface AcademicContextLike {
  state: "measured" | "provisional" | "legacy_uncalibrated" | "not_assessed" | "not_applicable";
  independentBand: string | null;
  supportedBand: string | null;
  instructionalBand: string | null;
  sufficiency: string | null;
  assessedAt: string | null;
}

export interface DomainInputs {
  tutorSlug: string;
  subject: string;
  subjectKey: string | null;
  scoringMode: "graded" | "gentle" | "unscored_reflective";
  latestPlan: LatestPlanLike | null;
  masteryRows: MasteryEvidenceRowLike[];
  skillEvidence: ReadonlyMap<string, SkillEvidenceState>;
  academic: AcademicContextLike | null;
  /** The revision's stored measurement claim + the artifact row's validity
   *  window, resolved in the route where the db is reachable. absent → the
   *  default no_validated_scale_pinned stands. */
  scaleClaim?: {
    kind: string | null;
    value: number | null;
    resolution: number | null;
    artifactId: string | null;
    expiresAt: string | null;
    withdrawnAt: string | null;
    approved: boolean;
    now: string;
  } | null;
  sessions: SessionRowLike[];
  explanations: ExplanationRowLike[];
  /** R7: profile revision facts, when a revision source is reachable. */
  revisions?: {
    active: { profileVersion: number; revisionId: string | null } | null;
    proposed: { profileVersion: number; revisionId: string | null } | null;
  } | null;
  /** D01: entry-check facts from the durable tables, when the domain's
   *  policy registry covers it. policyVersion is the ONLY gate: a domain
   *  with no registered policy gets available:false + reason, never a
   *  fabricated check. */
  entryCheck?: {
    policyVersion: string | null;
    session: { id: string; status: string } | null;
    evidence: { constructId: string; evidenceClass: "provisional" | "not_assessed"; createdAt: string | null }[];
  };
  /** R6 wiring: the governed external measurement for this domain, when the
   *  domain's evidence source serves one (speech/SLP governed assessment).
   *  Absent → no external-evidence row is rendered at all. */
  externalEvidence?: ExternalEvidenceLike | null;
  /** BK-F2: the skill catalogue the route resolved (server-side file).
   *  Absent → every tile / ledger row carries null catalogue fields. */
  catalogue?: SkillCatalogue | null;
  now: Date;
  policy?: ProgressionPolicy;
}

/* ------------------------------ helpers -------------------------------- */

const SIX: ReadonlySet<string> = new Set([
  "mastered_independent",
  "mastered_with_support",
  "emerging",
  "prerequisite_gap",
  "access_barrier",
  "not_assessed",
]);

/** BK-F2: the five catalogue fields for a skill id (nulls when unknown or
 *  when no catalogue was supplied). */
function catalogueFieldsOf(input: DomainInputs, skillId: string): SkillCatalogueFields {
  return input.catalogue ? input.catalogue.fieldsFor(skillId) : { ...NO_CATALOGUE_FIELDS };
}

function catalogueStateOf(input: DomainInputs): SkillCatalogueState {
  return input.catalogue?.state ?? "unavailable";
}

function sixStateOf(outcome: string | null | undefined): SixState {
  return outcome && SIX.has(outcome) ? (outcome as SixState) : "not_assessed";
}

function latestIso(values: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  for (const v of values) if (v && (!best || v > best)) best = v;
  return best;
}

function addDays(iso: string, days: number): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + days * 86_400_000).toISOString() : iso;
}

/** One mastery row is INDEPENDENT evidence iff its outcome says so; an
 *  accommodation never makes it supported, a hint/scaffold always does. */
function rowIsIndependent(r: MasteryEvidenceRowLike): boolean {
  return r.outcome === "mastered_independent";
}

/* ------------------------------ summary -------------------------------- */

export interface DomainSummary {
  tutorSlug: string;
  subject: string;
  subjectKey: string | null;
  scoringMode: DomainInputs["scoringMode"];
  evidenceClass: EvidenceClass;
  /** Why that class: baseline_measured | baseline_provisional | lesson_evidence | none. */
  evidenceBasis: "baseline_measured" | "baseline_provisional" | "baseline_legacy" | "lesson_evidence" | "entry_check_provisional" | "none";
  lastEvidenceAt: string | null;
  independentSkills: number;
  supportedSkills: number;
  targetStatus: LessonInstructionContract["curriculum"]["targetStatus"] | null;
  targetGrade: string | null;
  objectiveGradeBand: string | null;
  /** D01 entry-check facts: available when a policy covers the domain;
   *  sessionId/status when a session exists. Never a fabricated check. */
  entryCheck: {
    available: boolean;
    reason: string | null;
    sessionId: string | null;
    status: string | null;
  };
}

export function buildDomainSummary(input: DomainInputs): DomainSummary {
  const tiles = skillTiles(input);
  const academic = input.academic;
  let evidenceClass: EvidenceClass = "not_assessed";
  let basis: DomainSummary["evidenceBasis"] = "none";
  if (academic?.state === "measured") {
    evidenceClass = "measured";
    basis = "baseline_measured";
  } else if (academic?.state === "provisional") {
    evidenceClass = "provisional";
    basis = "baseline_provisional";
  } else if (academic?.state === "legacy_uncalibrated") {
    evidenceClass = "provisional";
    basis = "baseline_legacy";
  } else if (input.masteryRows.length > 0) {
    // Lesson evidence is direct task performance — measured in its own terms
    // (never a grade equivalent), labelled so.
    evidenceClass = input.scoringMode === "graded" ? "measured" : "reported";
    basis = "lesson_evidence";
  } else if (input.entryCheck?.evidence.some((e) => e.evidenceClass === "provisional")) {
    // D01: durable entry-check evidence is provisional in its own terms —
    // labelled, never upgraded to measured.
    evidenceClass = "provisional";
    basis = "entry_check_provisional";
  }
  const contract = input.latestPlan?.contract ?? null;
  return {
    tutorSlug: input.tutorSlug,
    subject: input.subject,
    subjectKey: input.subjectKey,
    scoringMode: input.scoringMode,
    evidenceClass,
    evidenceBasis: basis,
    lastEvidenceAt: latestIso([
      academic?.assessedAt ?? null,
      ...input.masteryRows.map((r) => r.createdAt),
    ]),
    independentSkills: tiles.filter((t) => t.state === "mastered_independent").length,
    supportedSkills: tiles.filter((t) => t.state !== "mastered_independent" && t.state !== "not_assessed").length,
    targetStatus: contract?.curriculum.targetStatus ?? null,
    targetGrade: contract?.curriculum.targetGrade ?? null,
    objectiveGradeBand: contract?.curriculum.objectiveGradeBand ?? null,
    entryCheck: (() => {
      const ec = input.entryCheck;
      if (!ec?.policyVersion) return { available: false, reason: "no_policy", sessionId: null, status: null };
      return { available: true, reason: null, sessionId: ec.session?.id ?? null, status: ec.session?.status ?? null };
    })(),
  };
}

/* ------------------------------- detail -------------------------------- */

export interface SkillTile extends SkillCatalogueFields {
  skillId: string;
  standardCode: string | null;
  isBridge: boolean;
  state: SixState;
  independentItems: number;
  supportedItems: number;
  /** Items answered without hints (not the same as novel — novelty is not
   *  tracked per item yet, so it is never claimed). */
  unhintedItems: number;
  lastAt: string | null;
  evidence: {
    latestScore: number;
    bestScore: number;
    observations: number;
    status: SkillEvidenceState["status"];
    masteredCurrent: boolean;
    recencyDays: number | null;
    needsRetentionCheck: boolean;
  } | null;
}

/** Every skill seen in the domain's evidence rows, newest evidence first —
 *  the ONE tile builder behind the detail's independent / supported lists
 *  and the paged skills list (BK-F2), so the two can never disagree. */
export function skillTiles(input: DomainInputs): SkillTile[] {
  const bySkill = new Map<string, MasteryEvidenceRowLike[]>();
  for (const r of input.masteryRows) {
    const list = bySkill.get(r.skillId) ?? [];
    list.push(r);
    bySkill.set(r.skillId, list);
  }
  const tiles: SkillTile[] = [];
  for (const [skillId, rows] of bySkill) {
    const ordered = [...rows].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    const latest = ordered[0]!;
    const ev = input.skillEvidence.get(skillId) ?? null;
    tiles.push({
      skillId,
      standardCode: latest.standardCode,
      isBridge: latest.standardCode === null,
      state: sixStateOf(latest.outcome),
      independentItems: rows.filter(rowIsIndependent).reduce((n, r) => n + r.attempted, 0),
      supportedItems: rows.filter((r) => !rowIsIndependent(r)).reduce((n, r) => n + r.attempted, 0),
      unhintedItems: rows.filter((r) => (r.hintsUsed ?? 0) === 0).reduce((n, r) => n + r.attempted, 0),
      lastAt: latest.createdAt,
      evidence: ev
        ? {
            latestScore: ev.latestScore,
            bestScore: ev.bestScore,
            observations: ev.observations,
            status: ev.status,
            masteredCurrent: ev.masteredCurrent,
            recencyDays: ev.recencyDays,
            needsRetentionCheck: ev.needsRetentionCheck,
          }
        : null,
      ...catalogueFieldsOf(input, skillId),
    });
  }
  return tiles.sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));
}

export type ConfidenceTier = "none" | "early" | "moderate" | "high";

export interface DomainEstimate {
  evidenceClass: EvidenceClass;
  academicState: AcademicContextLike["state"] | "no_baseline";
  independentBand: string | null;
  supportedBand: string | null;
  instructionalBand: string | null;
  sufficiency: string | null;
  assessedAt: string | null;
  /** Adult sentence, deterministic from the contract — never a model guess. */
  text: string;
  confidenceTier: ConfidenceTier;
  volume: { independentItems: number; required: number; policyVersion: string };
  exactGradeEquivalent:
    | { shown: false; reason: "no_validated_scale_pinned" }
    | { shown: false; reason: "scale_expired"; expiredAt: string }
    | { shown: true; value: number; precision: number; artifactId: string; expiresAt: string | null };
}

export function exactGradeEquivalentFor(
  sc: DomainInputs["scaleClaim"],
): DomainEstimate["exactGradeEquivalent"] {
  if (sc && sc.kind === "point" && sc.value !== null && sc.artifactId && sc.approved && !sc.withdrawnAt) {
    if (sc.expiresAt && Date.parse(sc.expiresAt) <= Date.parse(sc.now)) {
      return { shown: false, reason: "scale_expired", expiredAt: sc.expiresAt };
    }
    return { shown: true, value: sc.value, precision: sc.resolution ?? 0.5, artifactId: sc.artifactId, expiresAt: sc.expiresAt };
  }
  return { shown: false, reason: "no_validated_scale_pinned" };
}

function estimateText(contract: LessonInstructionContract | null, scoringMode: DomainInputs["scoringMode"]): string {
  if (!contract) return "No lesson plan has been built for this domain yet, so there is no instructional estimate.";
  const c = contract.curriculum;
  const supports: string[] = [];
  if (contract.access.audioSupport) supports.push("read-aloud");
  if (contract.access.stepSize !== "standard") supports.push("chunked steps");
  if (contract.access.requiredAccommodations.length) supports.push(contract.access.requiredAccommodations.join(", "));
  const keep = supports.length ? ` Keep ${supports.join(" and ")}.` : "";
  const bridges = contract.skills.bridgeSkills.map((b) => b.title);
  if (scoringMode !== "graded") {
    return `This domain is not scored for academic mastery (${scoringMode.replace(/_/g, " ")} mode). Participation and reflection are recorded, never promoted to mastery.${keep}`;
  }
  if (c.targetStatus === "bridge_only") {
    return `Teaching a grade-${c.objectiveGradeBand ?? "?"} building block as a bridge toward the grade-${c.targetGrade} target; no on-grade objective is pinned yet, so nothing here counts toward grade ${c.targetGrade}.${keep}`;
  }
  if (c.targetStatus === "unresolved") {
    return `No validated grade-${c.targetGrade} objective is bound for this domain yet (${c.remediation ?? "pin an objective"}).${keep}`;
  }
  const bridge = bridges.length ? ` with a ${bridges[0]} bridge` : "";
  return `Teach the grade-${c.targetGrade} target "${c.objectiveText ?? c.standardCodes[0] ?? "objective"}"${bridge}, with text at a grade-${contract.access.readingDemand} reading demand.${keep}`;
}

function confidenceTier(independentItems: number, policy: ProgressionPolicy): ConfidenceTier {
  if (independentItems <= 0) return "none";
  if (independentItems < policy.estimateModerateMinIndependentItems) return "early";
  if (independentItems < policy.estimateConfidentMinIndependentItems) return "moderate";
  return "high";
}

export interface NextCheck {
  kind: "retention" | "transfer" | "entry_check";
  skillId: string | null;
  label: string;
  /** Earliest date the policy says the check is due; null when no session anchors it. */
  dueAt: string | null;
  /** Delayed checks are planned by policy but NOT yet scheduled by the
   *  sequencer — stated, never implied. */
  scheduled: false;
}

export interface DomainDetail {
  tutorSlug: string;
  subject: string;
  subjectKey: string | null;
  scoringMode: DomainInputs["scoringMode"];
  summary: DomainSummary;
  profile: {
    revisionId: string | null;
    profileVersion: number | null;
    reviewStatus: "approved" | null;
  };
  /** R7: the active approved revision plus any proposed one under review —
   *  named separately, never blended. null when no revision source is
   *  reachable (renders nothing). */
  revisions: {
    active: { profileVersion: number; revisionId: string | null } | null;
    proposed: { profileVersion: number; revisionId: string | null } | null;
  } | null;
  target: {
    targetStatus: LessonInstructionContract["curriculum"]["targetStatus"];
    creditsTargetGrade: boolean;
    targetGrade: string;
    enrolledGrade: string;
    objectiveGradeBand: string | null;
    authority: string | null;
    sourceType: string | null;
    curriculumVersionId: string | null;
    unitTitle: string | null;
    objectiveText: string | null;
    standardCodes: string[];
    framework: string | null;
    plannerTargetSource: string | null;
    remediation: string | null;
    bridgeSkills: LessonInstructionContract["skills"]["bridgeSkills"];
    boundSkill: LessonInstructionContract["skills"]["targetSkill"];
    readingDemand: string;
    requiredAccommodations: string[];
    instructionLanguage: string;
    contractDigest: string;
    contractVersion: string;
    builtAt: string;
    servedRole: LessonConformanceResult["servedRole"] | null;
    contentSource: string | null;
    lessonSessionId: string;
  } | null;
  independent: SkillTile[];
  supported: SkillTile[];
  estimate: DomainEstimate;
  nextChecks: NextCheck[];
  ledger: Array<{
    id: string;
    skillId: string;
    standardCode: string | null;
    isBridge: boolean;
    independent: boolean;
    /** R2 three-way observation semantics, server-derived from stored
     *  fields only: hints/scaffold rung → supported; a supported outcome
     *  without them → guided (worked-example practice); else independent
     *  (a wrong answer can still be an INDEPENDENT observation). */
    independence: "independent" | "guided" | "supported";
    /** valid | access_barrier | unscored — inconclusive is not yet produced
     *  by the stored rows, so it is never claimed. */
    validity: "valid" | "access_barrier" | "unscored";
    /** valid && independent && on the target (a bridge never credits it). */
    countsTowardMastery: boolean;
    /** Stable reason when the row does not count (null when it does). */
    reasonCode: "access_barrier" | "hint_or_scaffold" | "guided_practice" | "unscored" | "bridge" | null;
    hintsUsed: number | null;
    supportLevel: number | null;
    attempted: number;
    correct: number;
    outcome: SixState;
    inputMode: string | null;
    sessionId: string;
    at: string | null;
    rubricVersion: string | null;
    /** Every persisted row counts; repeat-exposure / revealed rows are not
     *  persisted as evidence today, so "not counted" rows cannot appear. */
    counted: true;
  } & SkillCatalogueFields>;
  sessions: Array<{
    id: string;
    completedAt: string | null;
    contentSource: string | null;
    fallbackReason: string | null;
    servedRole: string | null;
    targetStatus: string | null;
    contractDigest: string | null;
  }>;
  explanations: Array<Pick<ExplanationRowLike, "id" | "decision" | "parentFacingSummary" | "teacherFacingSummary" | "createdAt" | "lessonSessionId">>;
  /** R6: provenance of the governed external measurement for this domain —
   *  classified ONCE server-side; null means no external source, not a
   *  downgrade. Clients render the class verbatim, never re-derive it. */
  externalEvidence: ExternalEvidenceClass | null;
  /** BK-F2: whether the catalogue fields could be resolved at all. */
  skillCatalogue: SkillCatalogueState;
  policyVersion: string;
}

function sessionContractFacts(q: Record<string, unknown> | null): { servedRole: string | null; targetStatus: string | null; contractDigest: string | null } {
  const ic = (q?.instructionContract ?? null) as Record<string, unknown> | null;
  return {
    servedRole: typeof ic?.servedRole === "string" ? ic.servedRole : null,
    targetStatus: typeof ic?.targetStatus === "string" ? ic.targetStatus : null,
    contractDigest: typeof ic?.digest === "string" ? ic.digest : null,
  };
}

export function buildDomainDetail(input: DomainInputs): DomainDetail {
  const policy = input.policy ?? PROGRESSION_POLICY;
  const summary = buildDomainSummary(input);
  const tiles = skillTiles(input);
  const contract = input.latestPlan?.contract ?? null;
  const independent = tiles.filter((t) => t.state === "mastered_independent");
  const supported = tiles.filter((t) => t.state !== "mastered_independent");

  // Evidence volume: independent items on the skills the current plan binds
  // (target + bridges); every domain skill when no plan exists.
  const boundIds = new Set<string>();
  if (contract) {
    if (contract.skills.targetSkill) boundIds.add(contract.skills.targetSkill.id);
    for (const b of contract.skills.bridgeSkills) boundIds.add(b.id);
  }
  const volumeTiles = boundIds.size ? tiles.filter((t) => boundIds.has(t.skillId)) : tiles;
  const independentItems = volumeTiles.reduce((n, t) => n + t.independentItems, 0);

  const lastCompleted = latestIso(input.sessions.map((s) => s.completedAt));
  const nextChecks: NextCheck[] = [];
  if (contract?.skills.targetSkill && input.scoringMode === "graded") {
    const bound = contract.skills.targetSkill;
    nextChecks.push({
      kind: "retention",
      skillId: bound.id,
      label: `Delayed retention · ${bound.title} · new items, no worked example`,
      dueAt: lastCompleted ? addDays(lastCompleted, policy.retentionCheckAfterDays) : null,
      scheduled: false,
    });
    if (contract.curriculum.targetStatus === "validated") {
      nextChecks.push({
        kind: "transfer",
        skillId: bound.id,
        label: `Transfer · ${bound.title} in a new context · independent`,
        dueAt: null,
        scheduled: false,
      });
    }
  }
  if (summary.evidenceClass === "not_assessed" && summary.entryCheck.available) {
    nextChecks.push({
      kind: "entry_check",
      skillId: null,
      label: summary.entryCheck.sessionId
        ? `Entry check for ${input.subject}`
        : `Entry check for ${input.subject} — ready when you are`,
      dueAt: null,
      scheduled: false,
    });
  }

  const academic = input.academic;
  const estimate: DomainEstimate = {
    evidenceClass: summary.evidenceClass,
    academicState: academic?.state ?? "no_baseline",
    independentBand: academic?.independentBand ?? null,
    supportedBand: academic?.supportedBand ?? null,
    instructionalBand: academic?.instructionalBand ?? null,
    sufficiency: academic?.sufficiency ?? null,
    assessedAt: academic?.assessedAt ?? null,
    text: estimateText(contract, input.scoringMode),
    confidenceTier: confidenceTier(independentItems, policy),
    volume: { independentItems, required: policy.estimateConfidentMinIndependentItems, policyVersion: policy.version },
    exactGradeEquivalent: exactGradeEquivalentFor(input.scaleClaim),
  };

  const target = contract && input.latestPlan
    ? {
        targetStatus: contract.curriculum.targetStatus,
        creditsTargetGrade: contract.curriculum.targetStatus === "validated",
        targetGrade: contract.curriculum.targetGrade,
        enrolledGrade: contract.curriculum.enrolledGrade,
        objectiveGradeBand: contract.curriculum.objectiveGradeBand,
        authority: contract.curriculum.authority,
        sourceType: contract.curriculum.sourceType,
        curriculumVersionId: contract.curriculum.curriculumVersionId,
        unitTitle: contract.curriculum.unitTitle,
        objectiveText: contract.curriculum.objectiveText,
        standardCodes: contract.curriculum.standardCodes,
        framework: contract.curriculum.framework,
        plannerTargetSource: contract.curriculum.plannerTargetSource,
        remediation: contract.curriculum.remediation,
        bridgeSkills: contract.skills.bridgeSkills,
        boundSkill: contract.skills.targetSkill,
        readingDemand: contract.access.readingDemand,
        requiredAccommodations: contract.access.requiredAccommodations,
        instructionLanguage: contract.language.instructionLanguage,
        contractDigest: contract.digest,
        contractVersion: contract.contractVersion,
        builtAt: contract.builtAt,
        servedRole: input.latestPlan.conformance?.servedRole ?? null,
        contentSource: input.latestPlan.contentSource,
        lessonSessionId: input.latestPlan.lessonSessionId,
      }
    : null;

  return {
    tutorSlug: input.tutorSlug,
    subject: input.subject,
    subjectKey: input.subjectKey,
    scoringMode: input.scoringMode,
    summary,
    profile: {
      revisionId: contract?.scope.profileRevisionId ?? null,
      profileVersion: contract?.scope.profileVersion ?? null,
      reviewStatus: contract?.scope.profileReviewStatus ?? null,
    },
    target,
    independent,
    supported,
    estimate,
    nextChecks,
    revisions: input.revisions ?? null,
    ledger: [...input.masteryRows]
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .map((r) => ({
        id: r.id,
        skillId: r.skillId,
        standardCode: r.standardCode,
        isBridge: r.standardCode === null,
        independent: rowIsIndependent(r),
        ...ledgerSemantics(r, input.scoringMode),
        hintsUsed: r.hintsUsed,
        supportLevel: r.supportLevel,
        attempted: r.attempted,
        correct: r.correct,
        outcome: sixStateOf(r.outcome),
        inputMode: r.inputMode,
        sessionId: r.lessonSessionId,
        at: r.createdAt,
        rubricVersion: r.modelVersion,
        counted: true as const,
        ...catalogueFieldsOf(input, r.skillId),
      })),
    sessions: input.sessions.map((s) => ({
      id: s.id,
      completedAt: s.completedAt,
      contentSource: s.contentSource,
      fallbackReason: s.fallbackReason,
      // Generated-lesson reserve: adult provenance ("Prepared ahead (generated)" + the generated date).
      ...reserveProvenanceOf(s.qualityGateResult),
      ...sessionContractFacts(s.qualityGateResult),
    })),
    explanations: input.explanations.map((e) => ({
      id: e.id,
      decision: e.decision,
      parentFacingSummary: e.parentFacingSummary,
      teacherFacingSummary: e.teacherFacingSummary,
      createdAt: e.createdAt,
      lessonSessionId: e.lessonSessionId,
    })),
    externalEvidence: input.externalEvidence ? classifyExternalEvidence(input.externalEvidence) : null,
    skillCatalogue: catalogueStateOf(input),
    policyVersion: policy.version,
  };
}

/** R2 ledger semantics from stored fields ONLY (§15 E response record).
 *  Never infers beyond what a row carries: accommodation-served rows keep
 *  independence; hints/scaffold rung mark supported; a supported outcome
 *  without them is guided practice; access barriers and unscored
 *  (reflective-mode) rows carry their validity, and only a valid,
 *  independent, on-target row counts toward mastery. */
function ledgerSemantics(
  r: MasteryEvidenceRowLike,
  scoringMode: DomainInputs["scoringMode"],
): Pick<
  DomainDetail["ledger"][number],
  "independence" | "validity" | "countsTowardMastery" | "reasonCode"
> {
  const isBridge = r.standardCode === null;
  const outcome = sixStateOf(r.outcome);
  const validity: "valid" | "access_barrier" | "unscored" =
    outcome === "access_barrier"
      ? "access_barrier"
      : scoringMode !== "graded" || outcome === "not_assessed"
        ? "unscored"
        : "valid";
  const hinted = (r.hintsUsed ?? 0) > 0 || (r.supportLevel ?? 0) > 1;
  const independence: "independent" | "guided" | "supported" =
    hinted
      ? "supported"
      : outcome === "mastered_with_support"
        ? "guided"
        : "independent";
  const countsTowardMastery = validity === "valid" && independence === "independent" && !isBridge;
  const reasonCode = countsTowardMastery
    ? null
    : validity === "access_barrier"
      ? "access_barrier"
      : validity === "unscored"
        ? "unscored"
        : isBridge
          ? "bridge"
          : hinted
            ? "hint_or_scaffold"
            : "guided_practice";
  return { independence, validity, countsTowardMastery, reasonCode };
}

/* --------------------------- session summary (F) ------------------------ */

export type NextChangeKind = "keep" | "fade_reversible" | "restore" | "check" | "unchanged";

export interface SessionAdaptiveSummary {
  sessionId: string;
  tutorSlug: string;
  subject: string;
  completedAt: string | null;
  durationMinutes: number | null;
  contentSource: string | null;
  fallbackReason: string | null;
  /** Generated-lesson reserve: present only for a lesson prepared ahead (adult provenance). */
  contentProvenance?: ReserveProvenance;
  contract: {
    targetStatus: string;
    targetGrade: string;
    objectiveGradeBand: string | null;
    objectiveText: string | null;
    standardCodes: string[];
    bridgeSkills: Array<{ id: string; title: string }>;
    readingDemand: string;
    requiredAccommodations: string[];
    instructionLanguage: string;
    digest: string;
    authority: string | null;
    curriculumVersionId: string | null;
  } | null;
  /** D08 + abc-design §C: server-derived bridge naming. "foundation" is
   *  emitted when the persisted `foundation-plan@v1` estimate says an active
   *  prerequisite spans more than one session; plannedSessions carries the
   *  {low,high} range summed over active prerequisites (legacy plans keep
   *  kind "warmup" and null — a skill count is not a session count).
   *  null when no bridge work was planned. */
  bridge: { kind: "warmup" | "foundation"; plannedSessions: { low: number; high: number } | null } | null;
  conformance: { servedRole: string; fullyVerified: boolean; hardFailure: boolean; checks: LessonConformanceResult["checks"] } | null;
  independent: Array<{ skillId: string; standardCode: string | null; isBridge: boolean; attempted: number; correct: number }>;
  supported: Array<{ skillId: string; standardCode: string | null; isBridge: boolean; attempted: number; correct: number; hintsUsed: number | null; supportLevel: number | null; outcome: SixState; reason: "hint_or_scaffold" | "access_barrier" | "prerequisite_gap" | "emerging" }>;
  uncertain: Array<{ skillId: string; observations: number; required: number; status: SkillEvidenceState["status"]; latestScore: number; reason: string }>;
  nextChanges: Array<{ kind: NextChangeKind; what: string; why: string }>;
  lastingVsDone: {
    sessionsCompleted: number;
    retentionChecks: { tracked: false; note: string };
    transferChecks: { tracked: false; note: string };
  };
  recentChanges: Array<{ at: string | null; text: string; kind: "decision" | "regression" }>;
  policyVersion: string;
}

export function buildSessionAdaptiveSummary(args: {
  session: SessionRowLike & { tutorSlug: string; subject: string };
  plan: LatestPlanLike | null;
  sessionRows: MasteryEvidenceRowLike[];
  skillEvidence: ReadonlyMap<string, SkillEvidenceState>;
  sessionExplanations: ExplanationRowLike[];
  recentExplanations: ExplanationRowLike[];
  sessionsCompleted: number;
  policy?: ProgressionPolicy;
}): SessionAdaptiveSummary {
  const policy = args.policy ?? PROGRESSION_POLICY;
  const contract = args.plan?.contract ?? null;
  const conformance = args.plan?.conformance ?? null;
  const s = args.session;
  const started = s.startedAt ? Date.parse(s.startedAt) : NaN;
  const completed = s.completedAt ? Date.parse(s.completedAt) : NaN;
  const durationMinutes =
    Number.isFinite(started) && Number.isFinite(completed) && completed >= started
      ? Math.round((completed - started) / 60_000)
      : null;

  const independent = args.sessionRows
    .filter(rowIsIndependent)
    .map((r) => ({ skillId: r.skillId, standardCode: r.standardCode, isBridge: r.standardCode === null, attempted: r.attempted, correct: r.correct }));
  const supported = args.sessionRows
    .filter((r) => !rowIsIndependent(r))
    .map((r) => {
      const outcome = sixStateOf(r.outcome);
      const reason: SessionAdaptiveSummary["supported"][number]["reason"] =
        outcome === "access_barrier" ? "access_barrier"
        : outcome === "prerequisite_gap" ? "prerequisite_gap"
        : (r.hintsUsed ?? 0) > 0 || (r.supportLevel ?? 0) > 1 ? "hint_or_scaffold"
        : "emerging";
      return { skillId: r.skillId, standardCode: r.standardCode, isBridge: r.standardCode === null, attempted: r.attempted, correct: r.correct, hintsUsed: r.hintsUsed, supportLevel: r.supportLevel, outcome, reason };
    });
  const uncertain: SessionAdaptiveSummary["uncertain"] = [];
  for (const skillId of new Set(args.sessionRows.map((r) => r.skillId))) {
    const ev = args.skillEvidence.get(skillId);
    if (!ev) continue;
    if (ev.status === "regressed" || ev.status === "emerging" || ev.observations < policy.masteryMinObservations) {
      uncertain.push({
        skillId,
        observations: ev.observations,
        required: policy.masteryMinObservations,
        status: ev.status,
        latestScore: ev.latestScore,
        reason:
          ev.status === "regressed"
            ? "a later weaker result lowered confidence; AIVO will check again before relying on it"
            : ev.observations < policy.masteryMinObservations
              ? `only ${ev.observations} of ${policy.masteryMinObservations} observations the policy needs`
              : "results are mixed; more independent items are needed",
      });
    }
  }

  const nextChanges: SessionAdaptiveSummary["nextChanges"] = [];
  if (contract) {
    if (contract.access.requiredAccommodations.length > 0) {
      nextChanges.push({
        kind: "keep",
        what: contract.access.requiredAccommodations.join(", "),
        why: "required accommodations are never faded by progress",
      });
    }
    for (const e of args.sessionExplanations) {
      const text = `${e.decision} ${e.teacherFacingSummary}`.toLowerCase();
      if (!text.includes("scaffold")) continue;
      if (text.includes("fade")) nextChanges.push({ kind: "fade_reversible", what: e.parentFacingSummary, why: "earned independence; comes back automatically on struggle" });
      else if (text.includes("restore")) nextChanges.push({ kind: "restore", what: e.parentFacingSummary, why: "support returned after a struggling session" });
    }
    if (contract.skills.targetSkill && args.session.subject && contract.sequence.scoringPolicy.producesAcademicMastery) {
      nextChanges.push({
        kind: "check",
        what: `Delayed retention on ${contract.skills.targetSkill.title} after ${policy.retentionCheckAfterDays} days with new items`,
        why: "policy retention plan (not yet auto-scheduled)",
      });
    }
    nextChanges.push({
      kind: "unchanged",
      what: contract.curriculum.targetStatus === "validated"
        ? `Target stays ${contract.curriculum.standardCodes[0] ?? contract.curriculum.objectiveText ?? "the pinned objective"} (grade ${contract.curriculum.targetGrade})`
        : `Target grade stays ${contract.curriculum.targetGrade}; the bound objective is ${contract.curriculum.targetStatus.replace(/_/g, " ")}`,
      why: "curriculum authority, grade and enrollment are not touched by progress",
    });
  }

  const recentChanges: SessionAdaptiveSummary["recentChanges"] = args.recentExplanations.map((e) => ({
    at: e.createdAt,
    text: e.parentFacingSummary,
    kind: "decision" as const,
  }));
  for (const u of uncertain) {
    if (u.status === "regressed") {
      recentChanges.push({
        at: s.completedAt,
        text: `A weaker result on ${u.skillId} lowered confidence. An older high score did not hide the newer evidence.`,
        kind: "regression",
      });
    }
  }
  recentChanges.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));

  return {
    sessionId: s.id,
    tutorSlug: s.tutorSlug,
    subject: s.subject,
    completedAt: s.completedAt,
    durationMinutes,
    contentSource: s.contentSource,
    fallbackReason: s.fallbackReason,
    ...reserveProvenanceOf(s.qualityGateResult),
    contract: contract
      ? {
          targetStatus: contract.curriculum.targetStatus,
          targetGrade: contract.curriculum.targetGrade,
          objectiveGradeBand: contract.curriculum.objectiveGradeBand,
          objectiveText: contract.curriculum.objectiveText,
          standardCodes: contract.curriculum.standardCodes,
          bridgeSkills: contract.skills.bridgeSkills.map((b) => ({ id: b.id, title: b.title })),
          readingDemand: contract.access.readingDemand,
          requiredAccommodations: contract.access.requiredAccommodations,
          instructionLanguage: contract.language.instructionLanguage,
          digest: contract.digest,
          authority: contract.curriculum.authority,
          curriculumVersionId: contract.curriculum.curriculumVersionId,
        }
      : null,
    // abc-design §C: "foundation" + the {low,high} session range come from
    // the persisted foundation-plan@v1 estimate (active prerequisites
    // only); a legacy plan without one keeps the honest warmup wording.
    bridge:
      contract && contract.skills.bridgeSkills.length > 0
        ? foundationBridgeDescriptor(args.plan?.foundationPlan ?? null)
        : null,
    conformance: conformance
      ? { servedRole: conformance.servedRole, fullyVerified: conformance.fullyVerified, hardFailure: conformance.hardFailure, checks: conformance.checks }
      : null,
    independent,
    supported,
    uncertain,
    nextChanges,
    lastingVsDone: {
      sessionsCompleted: args.sessionsCompleted,
      retentionChecks: { tracked: false, note: "Delayed retention checks are planned by policy but not yet scheduled or counted." },
      transferChecks: { tracked: false, note: "Transfer to a novel context is not yet tracked per item." },
    },
    recentChanges,
    policyVersion: policy.version,
  };
}

/* ------------------------- admin conformance (Admin 2) ------------------ */

export interface ConformanceCounts {
  windowDays: number;
  sessionsServed: number;
  contractBound: number;
  servedRoleTarget: number;
  servedRoleBridge: number;
  servedRoleUnbound: number;
  fullyVerified: number;
  hardFailures: number;
  bySource: Record<string, number>;
  byFallbackReason: Record<string, number>;
  cacheHitsWithOriginalReceipt: number;
  /** Not observable from learning-svc: the mirror lives in the web app's own store. */
  webLocalPrepareUses: { observable: false; note: string };
  crossTenantCacheReads: { byConstruction: 0; note: string };
}

export function summarizeConformance(
  rows: Array<{ contentSource: string | null; fallbackReason: string | null; qualityGateResult: Record<string, unknown> | null }>,
  windowDays: number,
): ConformanceCounts {
  const out: ConformanceCounts = {
    windowDays,
    sessionsServed: rows.length,
    contractBound: 0,
    servedRoleTarget: 0,
    servedRoleBridge: 0,
    servedRoleUnbound: 0,
    fullyVerified: 0,
    hardFailures: 0,
    bySource: {},
    byFallbackReason: {},
    cacheHitsWithOriginalReceipt: 0,
    webLocalPrepareUses: { observable: false, note: "The web-local mirror persists to the web app's own store; its serves never reach learning-svc. It is disabled in production unless AIVO_WEB_LOCAL_LESSON_SHELL=true." },
    crossTenantCacheReads: { byConstruction: 0, note: "The grounding key includes the tenant scope for tenant-authorized sources; a cross-tenant read cannot match." },
  };
  for (const r of rows) {
    const src = r.contentSource ?? "unknown";
    out.bySource[src] = (out.bySource[src] ?? 0) + 1;
    if (r.fallbackReason) out.byFallbackReason[r.fallbackReason] = (out.byFallbackReason[r.fallbackReason] ?? 0) + 1;
    const q = r.qualityGateResult ?? null;
    const facts = sessionContractFacts(q);
    if (facts.contractDigest) out.contractBound += 1;
    if (facts.servedRole === "target") out.servedRoleTarget += 1;
    else if (facts.servedRole === "bridge") out.servedRoleBridge += 1;
    else if (facts.servedRole === "unbound") out.servedRoleUnbound += 1;
    const conf = (q?.contractConformance ?? null) as Record<string, unknown> | null;
    if (conf?.fullyVerified === true) out.fullyVerified += 1;
    if (conf?.hardFailure === true) out.hardFailures += 1;
    const receipt = (q?.groundingReceipt ?? null) as Record<string, unknown> | null;
    if (receipt?.cacheProvenance && typeof receipt.cacheProvenance === "object") out.cacheHitsWithOriginalReceipt += 1;
  }
  return out;
}
