/**
 * Adaptive-learning read APIs (learning-svc) — the explainability +
 * progress-to-grade-level surfaces the adult dashboards read.
 *
 * Wire shapes match services/learning-svc/src/routes/adaptive.ts exactly:
 *
 *   GET /api/learning/learners/:learnerId/adaptation-explainability
 *   GET /api/learning/learners/:learnerId/progress-to-grade-level
 *
 * Reads go through the BFF (`/api/bff/learning/...`); when LEARNING_SVC_URL
 * is unset the BFF answers 503 SERVICE_UNCONFIGURED and the caller
 * (AdaptationExplainabilityCard) renders nothing — a quiet surface, never a
 * parent-facing error.
 */
import { taskEvidenceReceiptSchema, type TaskEvidenceReceipt } from "@aivo/lesson-shell/client";
import { TUTOR_SUBJECTS, type TutorKey } from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import type { LearnerSkillProgress } from "@/lib/lesson-shell/skill-progress";
import { viaService, viaServiceWrite } from "./wire/transport";
import type { SkillCatalogueFields, SkillCatalogueState, SkillListFilters, SkillListQuery, SkillSixState } from "./main-brain";
import { skillListParams } from "./skill-list-params";
import { jsonCall } from "./lesson-shell";

const SVC = "learning";

/** One persisted adaptation decision with its audience-facing summaries. */
export interface AdaptationExplainabilityEvent {
  id: string;
  decision: string;
  parentFacingSummary: string;
  teacherFacingSummary: string;
  learnerFacingSummary: string;
  confidence: number;
  createdAt: string | null;
  lessonSessionId: string | null;
}

/** Honest per-outcome skill counts (distinct skills by LATEST outcome). */
export interface MasteryOutcomeCounts {
  masteredIndependent: number;
  masteredWithSupport: number;
  emerging: number;
  prerequisiteGap: number;
  accessBarrier: number;
  notAssessed: number;
}

export interface SubjectProgress {
  subjectKey: string;
  /** Enrolled grade band — the curriculum target, never lowered by access. */
  gradeBand: string | null;
  /** Band the material is currently PRESENTED at. */
  deliveryLevel: string | null;
  /** gradeBand − deliveryLevel in bands (0 = presented at grade level). */
  gapBands: number | null;
  /** BX01: delivery level has reached the enrolled grade band. */
  caughtUp?: boolean;
  /** BX01: graph skills in [delivery level .. enrolled grade] not yet mastered independently. */
  skillsToGrade?: number | null;
  counts: MasteryOutcomeCounts;
  distinctSkills: number;
  latestTargetStandard: unknown;
  lastEvidenceAt: string | null;
}

export interface ProgressToGradeLevel {
  learnerId: string;
  gradeBand: string | null;
  subjects: Record<string, SubjectProgress>;
}

function ok<T>(data: T): Promise<Result<T>> {
  return Promise.resolve({ status: "success", data });
}

/** Recent adaptation decisions for one learner, newest first. */
export function listAdaptationExplainability(
  learnerId: string,
  limit = 6,
): Promise<Result<AdaptationExplainabilityEvent[]>> {
  return viaService<{ events?: AdaptationExplainabilityEvent[] }, AdaptationExplainabilityEvent[]>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptation-explainability?limit=${limit}`,
    (w) => (Array.isArray(w?.events) ? w.events : []),
    () => ok<AdaptationExplainabilityEvent[]>([]),
  );
}

/** Per-subject progress toward the enrolled grade. */
export function getProgressToGradeLevel(
  learnerId: string,
): Promise<Result<ProgressToGradeLevel | null>> {
  return viaService<ProgressToGradeLevel, ProgressToGradeLevel | null>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/progress-to-grade-level`,
    (w) => (w && typeof w === "object" && w.subjects ? w : null),
    () => ok<ProgressToGradeLevel | null>(null),
  );
}

/* ------------------------------------------------------------------------ */
/* Workstream 8 — adult read models (D per-domain view, F session summary,  */
/* Admin 2 conformance). Wire shapes mirror                                   */
/* services/learning-svc/src/services/adaptive-domain-view.ts exactly.        */
/* ------------------------------------------------------------------------ */

export type EvidenceClass = "measured" | "reported" | "inferred" | "provisional" | "not_assessed";
export type AdaptiveSixState =
  | "mastered_independent"
  | "mastered_with_support"
  | "emerging"
  | "prerequisite_gap"
  | "access_barrier"
  | "not_assessed";
export type TargetStatus = "validated" | "bridge_only" | "unresolved";
export type ServedRole = "target" | "bridge" | "unbound";

export interface AdaptiveDomainSummary {
  tutorSlug: string;
  subject: string;
  subjectKey: string | null;
  scoringMode: "graded" | "gentle" | "unscored_reflective";
  evidenceClass: EvidenceClass;
  evidenceBasis: "baseline_measured" | "baseline_provisional" | "baseline_legacy" | "lesson_evidence" | "none";
  lastEvidenceAt: string | null;
  independentSkills: number;
  supportedSkills: number;
  targetStatus: TargetStatus | null;
  targetGrade: string | null;
  objectiveGradeBand: string | null;
  entryCheck: {
    available: boolean;
    reason: string | null;
    sessionId: string | null;
    status: string | null;
  };
}

export interface AdaptiveDomainsResponse {
  learnerId: string;
  profile: { revisionId: string; profileVersion: number; reviewStatus: "approved" } | null;
  domains: AdaptiveDomainSummary[];
  invariants: { noGlobalLevel: true; noMentalAge: true; noMasteryPercent: true; exactGradeEquivalent: string };
}

/** BK-F2: every tile carries the catalogue's readable fields (optional on older servers). */
export interface AdaptiveSkillTile extends SkillCatalogueFields {
  learnerProgress?: LearnerSkillProgress["state"] | null;
  skillId: string;
  standardCode: string | null;
  isBridge: boolean;
  state: AdaptiveSixState;
  independentItems: number;
  supportedItems: number;
  unhintedItems: number;
  lastAt: string | null;
  evidence: {
    latestScore: number;
    bestScore: number;
    observations: number;
    status: "mastered_current" | "mastered_stale" | "regressed" | "emerging" | "not_demonstrated";
    masteredCurrent: boolean;
    recencyDays: number | null;
    needsRetentionCheck: boolean;
  } | null;
}

export interface AdaptiveNextCheck {
  kind: "retention" | "transfer" | "entry_check";
  skillId: string | null;
  label: string;
  dueAt: string | null;
  scheduled: false;
}

export interface AdaptiveDomainDetail {
  tutorSlug: string;
  subject: string;
  subjectKey: string | null;
  scoringMode: AdaptiveDomainSummary["scoringMode"];
  summary: AdaptiveDomainSummary;
  profile: { revisionId: string | null; profileVersion: number | null; reviewStatus: "approved" | null };
  /** R7: active vs proposed revision, when the source is reachable (null → render nothing). */
  revisions: {
    active: { profileVersion: number; revisionId: string | null } | null;
    proposed: { profileVersion: number; revisionId: string | null } | null;
  } | null;
  target: {
    targetStatus: TargetStatus;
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
    bridgeSkills: Array<{ id: string; title: string; gradeBand: string; standardCode: string | null; reason: string }>;
    boundSkill: { id: string; title: string; gradeBand: string; standardCode: string | null } | null;
    readingDemand: string;
    requiredAccommodations: string[];
    instructionLanguage: string;
    contractDigest: string;
    contractVersion: string;
    builtAt: string;
    servedRole: ServedRole | null;
    contentSource: string | null;
    lessonSessionId: string;
  } | null;
  independent: AdaptiveSkillTile[];
  supported: AdaptiveSkillTile[];
  estimate: {
    evidenceClass: EvidenceClass;
    academicState: string;
    independentBand: string | null;
    supportedBand: string | null;
    instructionalBand: string | null;
    sufficiency: string | null;
    assessedAt: string | null;
    text: string;
    confidenceTier: "none" | "early" | "moderate" | "high";
    volume: { independentItems: number; required: number; policyVersion: string };
    exactGradeEquivalent:
      | { shown: false; reason: "no_validated_scale_pinned" | "scale_expired"; expiredAt?: string }
      | { shown: true; value: number; precision: number; artifactId: string; expiresAt: string | null };
  };
  /** R6: server-classified provenance of the domain's external evidence.
   *  null = no external source; render the class verbatim, never re-derive. */
  externalEvidence: {
    evidenceClass: "measured" | "reported";
    basis: "external" | "external_report";
    instrument: string | null;
    measuredAt: string | null;
  } | null;
  nextChecks: AdaptiveNextCheck[];
  ledger: Array<{
    id: string;
    skillId: string;
    standardCode: string | null;
    isBridge: boolean;
    independent: boolean;
    independence: "independent" | "guided" | "supported";
    validity: "valid" | "access_barrier" | "unscored";
    countsTowardMastery: boolean;
    reasonCode: "access_barrier" | "hint_or_scaffold" | "guided_practice" | "unscored" | "bridge" | null;
    hintsUsed: number | null;
    supportLevel: number | null;
    attempted: number;
    correct: number;
    outcome: AdaptiveSixState;
    inputMode: string | null;
    sessionId: string;
    at: string | null;
    rubricVersion: string | null;
    counted: true;
  } & SkillCatalogueFields>;
  sessions: Array<{ id: string; completedAt: string | null; contentSource: string | null; fallbackReason: string | null; servedRole: string | null; targetStatus: string | null; contractDigest: string | null }>;
  explanations: Array<{ id: string; decision: string; parentFacingSummary: string; teacherFacingSummary: string; createdAt: string | null; lessonSessionId: string | null }>;
  /** BK-F2: whether the catalogue fields could be resolved (absent on older servers). */
  skillCatalogue?: SkillCatalogueState;
  policyVersion: string;
}

/** BK-F2: one sub-domain's counts over the filtered skills (every filter except `state`). */
export interface AdaptiveSkillGroup {
  subDomain: string | null;
  skills: number;
  byState: Record<SkillSixState, number>;
  /** Catalogue skills in this sub-domain for the tutor's subjects (and `grade`); null for the no-sub-domain group. */
  catalogueSkills: number | null;
}

/** BK-F2: GET /adaptive/domains/:tutorSlug/skills — one page of the domain's skill tiles. */
export interface AdaptiveDomainSkillsPage {
  contract: "adaptive-domain-skills.v1";
  learnerId: string;
  tutorSlug: string;
  subject: string;
  subjectKey: string | null;
  state: "ok" | "empty";
  reason: "no_evidence_recorded" | "no_match_for_filter" | null;
  readAt: string;
  skills: AdaptiveSkillTile[];
  limit: number;
  nextCursor: string | null;
  matched: number;
  sort: "subdomain" | "recent";
  filters: SkillListFilters;
  groups: AdaptiveSkillGroup[];
  /** Tiles come from the domain's newest `rowLimit` evidence rows. */
  evidenceWindow: { rows: number; rowLimit: number; truncated: boolean };
  skillCatalogue: SkillCatalogueState;
}

export interface SessionAdaptiveSummary {
  sessionId: string;
  tutorSlug: string;
  subject: string;
  completedAt: string | null;
  durationMinutes: number | null;
  contentSource: string | null;
  fallbackReason: string | null;
  contract: {
    targetStatus: TargetStatus;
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
  /** D08 server-derived bridge naming (null = no bridge work planned). */
  bridge: { kind: "warmup" | "foundation"; plannedSessions: { low: number; high: number } | null } | null;
  conformance: { servedRole: ServedRole; fullyVerified: boolean; hardFailure: boolean; checks: Array<{ check: string; verdict: string; note: string }> } | null;
  independent: Array<{ skillId: string; standardCode: string | null; isBridge: boolean; attempted: number; correct: number }>;
  supported: Array<{ skillId: string; standardCode: string | null; isBridge: boolean; attempted: number; correct: number; hintsUsed: number | null; supportLevel: number | null; outcome: AdaptiveSixState; reason: "hint_or_scaffold" | "access_barrier" | "prerequisite_gap" | "emerging" }>;
  uncertain: Array<{ skillId: string; observations: number; required: number; status: string; latestScore: number; reason: string }>;
  nextChanges: Array<{ kind: "keep" | "fade_reversible" | "restore" | "check" | "unchanged"; what: string; why: string }>;
  lastingVsDone: {
    sessionsCompleted: number;
    retentionChecks: { tracked: false; note: string };
    transferChecks: { tracked: false; note: string };
  };
  recentChanges: Array<{ at: string | null; text: string; kind: "decision" | "regression" }>;
  policyVersion: string;
}

export interface AdaptiveConformance {
  tenantScope: string;
  generatedAt: string;
  counts: {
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
    webLocalPrepareUses: { observable: false; note: string };
    crossTenantCacheReads: { byConstruction: 0; note: string };
  };
}

const unavailable = <T,>(): Promise<Result<T>> =>
  Promise.resolve({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "learning-svc is not configured here" } } as Result<T>);

/** D: every tutor domain with its evidence class and target status. */
export function listAdaptiveDomains(learnerId: string): Promise<Result<AdaptiveDomainsResponse>> {
  return viaService<AdaptiveDomainsResponse, AdaptiveDomainsResponse>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/domains`,
    (w) => w,
    () => unavailable<AdaptiveDomainsResponse>(),
  );
}

/** B03: admin access to child-level data carries a support reason (`x-support-reason`). */
export interface SupportAccessOptions {
  supportReason?: string;
}

/** D: one domain in full. */
export function getAdaptiveDomain(
  learnerId: string,
  tutorSlug: string,
  opts?: SupportAccessOptions,
): Promise<Result<AdaptiveDomainDetail>> {
  return viaService<AdaptiveDomainDetail, AdaptiveDomainDetail>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/domains/${encodeURIComponent(tutorSlug)}`,
    (w) => w,
    () => unavailable<AdaptiveDomainDetail>(),
    { supportReason: opts?.supportReason },
  );
}

/**
 * BK-F2: one page of a domain's skill tiles, filtered / searched server-side.
 * `sort` is "subdomain" (default: sub-domain, then label) or "recent"; pass
 * `nextCursor` back as `cursor` with the same filters and sort.
 */
export function listAdaptiveDomainSkills(
  learnerId: string,
  tutorSlug: string,
  query: SkillListQuery & { sort?: "subdomain" | "recent" } = {},
  opts?: SupportAccessOptions,
): Promise<Result<AdaptiveDomainSkillsPage>> {
  const params = skillListParams(query);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return viaService<AdaptiveDomainSkillsPage, AdaptiveDomainSkillsPage>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/domains/${encodeURIComponent(tutorSlug)}/skills${suffix}`,
    (w) => w,
    () => unavailable<AdaptiveDomainSkillsPage>(),
    { supportReason: opts?.supportReason },
  );
}

export async function listLearnerPathProgress(learnerId: string, tutorSlug: string): Promise<Result<{ skills: LearnerSkillProgress[]; partial: boolean }>> {
  const subjects = TUTOR_SUBJECTS[tutorSlug as TutorKey] ?? [];
  const [results, reviews] = await Promise.all([
    Promise.all(subjects.map(async (subject) => ({
      subject,
      result: await listAdaptiveDomainSkills(learnerId, tutorSlug, { subject: [subject], sort: "recent", limit: 100 }),
    }))),
    jsonCall<LearnerSkillProgress[]>(`/api/learn/retention/skills?${new URLSearchParams({ learnerId, tutor: tutorSlug })}`),
  ]);
  const skills: LearnerSkillProgress[] = [];
  let partial = reviews.status !== "success" || !reviews.data;
  for (const { subject, result } of results) {
    if (result.status !== "success" || !result.data || result.data.tutorSlug !== tutorSlug || result.data.subject !== subject) {
      partial = true;
      continue;
    }
    partial ||= Boolean(result.data.nextCursor || result.data.evidenceWindow?.truncated);
    for (const tile of result.data.skills) {
      if (tile.learnerProgress) skills.push({ skillId: tile.skillId, subject, label: tile.label ?? null, state: tile.learnerProgress });
    }
  }
  const seen = new Set(skills.map((skill) => JSON.stringify([skill.subject, skill.skillId])));
  for (const skill of reviews.status === "success" ? reviews.data ?? [] : []) {
    if (skill.state === "reviewed" && subjects.some((subject) => subject === skill.subject)
        && !seen.has(JSON.stringify([skill.subject, skill.skillId]))) skills.push(skill);
  }
  return { status: "success", data: { skills, partial } };
}

/** F: the latest completed session's adult summary (404 → error result, rendered as honest absence). */
export function getLatestSessionAdaptiveSummary(learnerId: string, tutorSlug?: string): Promise<Result<SessionAdaptiveSummary>> {
  const q = tutorSlug ? `?tutor=${encodeURIComponent(tutorSlug)}` : "";
  return viaService<SessionAdaptiveSummary, SessionAdaptiveSummary>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/sessions/latest-summary${q}`,
    (w) => w,
    () => unavailable<SessionAdaptiveSummary>(),
  );
}

/** F / E sidecar: one session's adult summary. */
export function getSessionAdaptiveSummary(learnerId: string, sessionId: string): Promise<Result<SessionAdaptiveSummary>> {
  return viaService<SessionAdaptiveSummary, SessionAdaptiveSummary>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/sessions/${encodeURIComponent(sessionId)}/adaptive-summary`,
    (w) => w,
    () => unavailable<SessionAdaptiveSummary>(),
  );
}

/** Admin 2: tenant-scoped contract & cache conformance counts. */
export function getAdaptiveConformance(days = 7): Promise<Result<AdaptiveConformance>> {
  return viaService<AdaptiveConformance, AdaptiveConformance>(
    SVC,
    `/api/learning/admin/adaptive/conformance?days=${days}`,
    (w) => w,
    () => unavailable<AdaptiveConformance>(),
  );
}

/** Admin 3: list the learner's active teacher objective pins. */
export function listObjectivePins(
  learnerId: string,
  opts?: SupportAccessOptions,
): Promise<Result<{ pins: Array<{ tutorSlug: string; objectiveId: string; pinnedAt: string; pinnedBy: string }> }>> {
  return viaService(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/objective-pins`,
    (w) => w as { pins: Array<{ tutorSlug: string; objectiveId: string; pinnedAt: string; pinnedBy: string }> },
    () => unavailable(),
    { supportReason: opts?.supportReason },
  );
}

/** Admin 3: pin the learner's current target objective for a domain. */
export function pinTeacherObjective(
  learnerId: string,
  tutorSlug: string,
  input: { objectiveId: string; objectiveSnapshot?: Record<string, unknown> | null; districtManaged?: boolean },
  opts?: SupportAccessOptions,
): Promise<Result<{ pin: { id: string; tutorSlug: string; objectiveId: string; pinnedAt: string } }>> {
  return viaServiceWrite(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/domains/${encodeURIComponent(tutorSlug)}/objective-pin`,
    { method: "POST", body: input, supportReason: opts?.supportReason },
    (w) => w as { pin: { id: string; tutorSlug: string; objectiveId: string; pinnedAt: string } },
    () => unavailable(),
  );
}

/** Admin 3: remove the teacher pin for a learner domain. */
export function unpinTeacherObjective(
  learnerId: string,
  tutorSlug: string,
  opts?: SupportAccessOptions,
): Promise<Result<{ ok: true }>> {
  return viaServiceWrite(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/domains/${encodeURIComponent(tutorSlug)}/objective-pin`,
    { method: "DELETE", supportReason: opts?.supportReason },
    (w) => w as { ok: true },
    () => unavailable(),
  );
}

/** One server-authoritative task-support receipt as an authorized adult sees it. */
export interface AdultTaskEvidenceReceipt {
  responseId: string;
  sessionId: string;
  stepId: string;
  itemKey: string;
  /** The item's review state — anything but "approved" is not approved curriculum. */
  itemReviewStatus: string;
  construct: string;
  subjects: string[];
  recordedAt: string;
  storedResult: string;
  response: { schema: string; value: unknown };
  evidence: TaskEvidenceReceipt;
}

export interface AdultTaskEvidence {
  contractVersion: "task-support@v1";
  learnerId: string;
  relationship: string;
  receipts: AdultTaskEvidenceReceipt[];
  supportRecommendations: unknown[];
}

/**
 * task-support@v1 adult evidence (authorized adults only; a learner token
 * gets 403). Receipts whose evidence doesn't parse are dropped, never guessed.
 */
export function getLearnerTaskEvidence(learnerId: string, limit = 20): Promise<Result<AdultTaskEvidence>> {
  return viaService<AdultTaskEvidence, AdultTaskEvidence>(
    SVC,
    `/api/learning/task-support/learners/${encodeURIComponent(learnerId)}/evidence?limit=${limit}`,
    (w) => ({
      ...w,
      receipts: (Array.isArray(w?.receipts) ? w.receipts : []).filter((r) => taskEvidenceReceiptSchema.safeParse(r?.evidence).success),
      supportRecommendations: Array.isArray(w?.supportRecommendations) ? w.supportRecommendations : [],
    }),
    () => unavailable<AdultTaskEvidence>(),
  );
}
