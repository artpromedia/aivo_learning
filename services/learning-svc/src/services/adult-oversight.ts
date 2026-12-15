/**
 * Adult oversight read model `adult-oversight/1` (Profile Visibility & Recap
 * pack, Prompt 1 §6; P18–P20). The wire contract lives in @aivo/lesson-shell
 * (oversight-wire.ts); this module turns PERSISTED facts into it:
 *
 *   objective / evidence / adaptation  ← the Workstream 8 domain projection
 *                                        (buildDomainDetail over the same plan,
 *                                        evidence and revision rows) — never a
 *                                        second mastery calculation;
 *   supports                           ← the governing-profile lookup, the
 *                                        session's support ledger (plan +
 *                                        client delivery CLAIMS), the 0335
 *                                        decision record and access barriers;
 *   recap                              ← quick-preview assignment + 0333
 *                                        explanation requests (engagement only);
 *   gaps                               ← derived from the above, each with a
 *                                        real review path.
 *
 * Every section is read independently: one failed read becomes that
 * section's `service_unavailable` (retryable), the rest still render — a
 * failed fetch is never an empty success and never zero progress.
 */
import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import {
  accessBarrierEvents,
  adaptiveLessonPlans,
  learningCorrectionImpactRecords,
  learningCorrectionIncidents,
  lessonExplainerAssets,
  lessonSessionExplainers,
  lessonSessionExplanationRequests,
  lessonSessions,
  lessonSupportDecisions,
  teacherObjectivePins,
  type GoverningProfileLookup,
} from "@aivo/db";
import {
  resolveSupportRequirements,
  SUBJECT_ACCESS_POLICY,
  SUPPORT_CATALOG,
  type ContractSupports,
  type SupportKey,
} from "@aivo/pedagogy";
import {
  ADULT_OVERSIGHT_VERSION,
  OVERSIGHT_OUTCOME_STATE,
  type ClassOversightExceptions,
  type OversightAction,
  type OversightAdaptation,
  type OversightAudience,
  type OversightContentServed,
  type OversightCorrection,
  type OversightEvidence,
  type OversightFreshnessPolicy,
  type OversightGap,
  type OversightGapKind,
  type OversightObjective,
  type OversightOutcome,
  type OversightRecap,
  type OversightRecapItem,
  type OversightSection,
  type OversightSubjectCard,
  type OversightSupportAuthority,
  type OversightSupportItem,
  type OversightSupportOutcome,
  type OversightSupports,
  type SubjectOversight,
} from "@aivo/lesson-shell";
import type { DomainDetail } from "./adaptive-domain-view.js";
import type { SessionSupportLedger } from "./support-delivery.js";

export const OVERSIGHT_FRESHNESS_POLICY: OversightFreshnessPolicy = {
  version: "adult-oversight-freshness/1",
  staleAfterDays: 28,
  agingAfterDays: 10,
  minObservations: 3,
};
/** Access barriers older than this are history, not an open gap. */
const BARRIER_WINDOW_DAYS = 30;
const RECAP_SESSION_LIMIT = 5;
const SECTION_RETRY = { retryable: true as const, afterSeconds: 30 };

type Relationship = string;

/** Oversight is an ADULT surface; a learner's own token is refused. */
export function audienceFor(relationship: Relationship): OversightAudience | null {
  if (relationship === "guardian" || relationship === "caregiver") return "family";
  if (relationship === "teacher") return "teacher";
  if (relationship === "therapist") return "care_team";
  return null;
}

export const OVERSIGHT_RELATIONSHIPS = ["guardian", "caregiver", "teacher", "therapist"] as const;

/* ------------------------------ envelopes ------------------------------- */

export function sectionOf<T>(outcome: OversightOutcome, data: T | null, asOf?: string | null): OversightSection<T> {
  return {
    state: OVERSIGHT_OUTCOME_STATE[outcome],
    data,
    ...(asOf ? { asOf } : {}),
    ...(outcome === "ok" ? {} : { reason: outcome }),
    ...(outcome === "service_unavailable" ? { retry: SECTION_RETRY } : {}),
  };
}

export function unavailableSection<T>(): OversightSection<T> {
  return sectionOf<T>("service_unavailable", null);
}

/** A read that failed (distinct from a read that found nothing). */
export const FAILED = Symbol("read_failed");
export type Read<T> = T | typeof FAILED;

let faultsForTests: readonly string[] | null = null;
/** Test seam: the named reads fail, exercising service_unavailable / partial. */
export function setOversightFaultsForTests(names: readonly string[] | null): void {
  faultsForTests = names;
}

export async function attempt<T>(fn: () => Promise<T>, log?: { warn: (o: unknown, m: string) => void }, what?: string): Promise<Read<T>> {
  try {
    if (what && faultsForTests?.includes(what)) throw new Error(`injected_fault:${what}`);
    return await fn();
  } catch (err) {
    log?.warn({ event: "adult_oversight.read_failed", what, err }, "oversight section read failed (reported as service_unavailable)");
    return FAILED;
  }
}

/* ------------------------------- facts ---------------------------------- */

export interface LatestSessionFacts {
  id: string;
  status: string | null;
  startedAt: string | null;
  completedAt: string | null;
  contentSource: string | null;
  templateId: string | null;
  lessonVersion: number | null;
  lessonTitle: string | null;
  supportLedger: SessionSupportLedger | null;
}

export interface LatestPlanFacts {
  lessonSessionId: string;
  createdAt: string | null;
  contentSource: string | null;
  supportRequirements: ContractSupports | null;
  contractVerdict: OversightContentServed["contractVerdict"];
}

export interface DecisionFacts {
  boundary: "prepare" | "resume" | "reconcile";
  status: string;
  unavailableKeys: string[];
  reasonCodes: string[];
  lessonSessionId: string | null;
  at: string;
}

export interface RecapRow {
  kind: OversightRecapItem["kind"];
  format: OversightRecapItem["format"];
  status: OversightRecapItem["status"];
  reasonCode: string | null;
  playbackState: string;
  progressMs: number | null;
  completedAt: string | null;
  skippedAt: string | null;
  language: string | null;
  lessonSessionId: string;
  at: string | null;
}

export interface OversightCaller {
  relationship: Relationship;
  /** Upper-cased platform role (PARENT, TEACHER, SPED_LEAD, …). */
  role: string;
}

export interface SubjectOversightFacts {
  learnerId: string;
  tutorSlug: string;
  subject: string;
  audience: OversightAudience;
  caller: OversightCaller;
  now: Date;
  domain: Read<DomainDetail>;
  latestSession: Read<LatestSessionFacts | null>;
  latestPlan: Read<LatestPlanFacts | null>;
  profile: Read<GoverningProfileLookup>;
  decision: Read<DecisionFacts | null>;
  barriers: Read<Array<{ kind: string; at: string; lessonSessionId: string | null }>>;
  recap: Read<RecapRow[]>;
  pin: Read<{ objectiveId: string; pinnedAt: string | null } | null>;
}

/* ------------------------------ helpers --------------------------------- */

const DAY_MS = 86_400_000;

function ageDays(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / DAY_MS)) : null;
}

function iso(v: unknown): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function subjectKeysForTutor(tutorSlug: string): string[] {
  return [...new Set(SUBJECT_ACCESS_POLICY.filter((r) => r.tutorKey === tutorSlug).map((r) => r.subjectKey))];
}

/** Authority → plain-language class; trimmed for audiences outside it. */
export function authorityClass(authorities: readonly string[], level: string, audience: OversightAudience): OversightSupportAuthority | null {
  if (level === "learner_selected") return "learner";
  const order: Array<[string, OversightSupportAuthority]> = [
    ["iep", "school_plan"],
    ["therapist", "care_team"],
    ["parent", "family"],
    ["teacher", "teacher"],
    ["baseline", "baseline"],
    ["system", "system"],
  ];
  const cls = order.find(([a]) => authorities.includes(a))?.[1] ?? "system";
  // A teacher implements the support; WHO outside school required it (family
  // or care team) is not theirs to see — they still see that it is required.
  if (audience === "teacher" && (cls === "family" || cls === "care_team")) return null;
  return cls;
}

function supportLabel(key: string): string {
  return (SUPPORT_CATALOG as Record<string, { label?: string }>)[key]?.label ?? key;
}

/** What became of one support, from the plan's delivery facts + the device's latest claim. */
export function supportOutcome(
  delivery: { state: string; route: string | null; verification: string } | null,
  lastReport: { state: string } | null,
  activeBarrier: boolean,
): OversightSupportOutcome {
  if (activeBarrier || lastReport?.state === "unavailable") return "unavailable";
  if (!delivery || delivery.state === "not_applicable") return lastReport ? "delivered_reported" : "not_applicable";
  if (delivery.state === "unavailable") return "unavailable";
  if (delivery.route === "equivalent" || delivery.route === "adult_provided" || delivery.verification === "adult_attested") return "equivalent";
  if (lastReport && (lastReport.state === "presented" || lastReport.state === "used" || lastReport.state === "restored")) return "delivered_reported";
  if (delivery.verification === "server_verified") return "delivered_verified";
  return "unverified";
}

/* ------------------------------ actions --------------------------------- */

const SCHOOL_REVIEW_ROLES = new Set(["SPED_LEAD", "SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"]);

export function reviewRequestAction(learnerId: string, tutorSlug: string, gapId: string): OversightAction {
  return {
    action: "request_support_review",
    method: "POST",
    route: `/api/learning/learners/${learnerId}/oversight/${tutorSlug}/review-requests`,
    body: { gapId },
    owner: "support_team",
    permitted: true,
    requiresApproval: true,
    amendsProfile: false,
  };
}

function profileActions(learnerId: string, revisionId: string | null, caller: OversightCaller, audience: OversightAudience): OversightAction[] {
  const out: OversightAction[] = [];
  if (audience === "family") {
    out.push({
      action: "view_profile",
      method: "GET",
      route: `/api/assessments/learner/${learnerId}/profile/family-view`,
      owner: "family",
      permitted: caller.relationship === "guardian",
      requiresApproval: false,
      amendsProfile: false,
    });
    if (revisionId) {
      out.push({
        action: "request_profile_change",
        method: "POST",
        route: `/api/assessments/learner/${learnerId}/profile/revisions/${revisionId}/acknowledge`,
        body: { decision: "changes_requested" },
        owner: "family",
        permitted: caller.relationship === "guardian",
        requiresApproval: true,
        amendsProfile: false,
      });
    }
  }
  if (revisionId) {
    out.push({
      action: "review_profile_revision",
      method: "POST",
      route: `/api/assessments/learner/${learnerId}/profile/revisions/${revisionId}/review`,
      owner: "school_review",
      permitted: SCHOOL_REVIEW_ROLES.has(caller.role),
      requiresApproval: true,
      amendsProfile: false,
    });
  }
  return out;
}

function instructionalActions(learnerId: string, tutorSlug: string, caller: OversightCaller, audience: OversightAudience): OversightAction[] {
  if (audience !== "teacher") return [];
  const teacher = caller.role === "TEACHER";
  return [
    {
      action: "pin_objective",
      method: "POST",
      route: `/api/learning/learners/${learnerId}/adaptive/domains/${tutorSlug}/objective-pin`,
      owner: "teacher",
      permitted: teacher,
      requiresApproval: false,
      amendsProfile: false,
    },
    {
      action: "assign_practice",
      method: "POST",
      route: "/api/learning/assignments",
      owner: "teacher",
      permitted: teacher,
      requiresApproval: false,
      amendsProfile: false,
    },
  ];
}

/* ------------------------------ sections -------------------------------- */

function objectiveSection(f: SubjectOversightFacts): OversightSection<OversightObjective> {
  if (f.domain === FAILED) return unavailableSection();
  const target = f.domain.target;
  const session = f.latestSession === FAILED ? null : f.latestSession;
  const plan = f.latestPlan === FAILED ? null : f.latestPlan;
  const pin = f.pin === FAILED ? null : f.pin;
  if (!target && !session) return sectionOf<OversightObjective>("no_data", null);
  const contentServed: OversightContentServed | null = session
    ? {
        lessonSessionId: session.id,
        sessionStatus: session.status,
        lessonTemplateId: session.templateId,
        lessonVersion: session.lessonVersion,
        lessonTitle: session.lessonTitle,
        contentSource: plan && plan.lessonSessionId === session.id ? plan.contentSource ?? session.contentSource : session.contentSource,
        servedRole: target && target.lessonSessionId === session.id ? target.servedRole : null,
        contractVerdict: plan && plan.lessonSessionId === session.id ? plan.contractVerdict : "not_evaluated",
        servedAt: session.startedAt,
      }
    : null;
  const data: OversightObjective = {
    objectiveText: target?.objectiveText ?? null,
    standardCodes: target?.standardCodes ?? [],
    framework: target?.framework ?? null,
    boundSkillId: (target?.boundSkill as { skillId?: string } | null | undefined)?.skillId ?? null,
    targetStatus: target?.targetStatus ?? null,
    targetGrade: target?.targetGrade ?? null,
    enrolledGrade: target?.enrolledGrade ?? null,
    bridge: {
      active: (target?.bridgeSkills?.length ?? 0) > 0 || target?.targetStatus === "bridge_only",
      skillIds: (target?.bridgeSkills ?? []).map((b) => (b as { skillId?: string }).skillId ?? String(b)).filter(Boolean),
      remediation: target?.remediation ?? null,
    },
    teacherPin: pin,
    contentServed,
  };
  const asOf = target?.builtAt ?? session?.startedAt ?? null;
  const days = ageDays(session?.startedAt ?? target?.builtAt ?? null, f.now);
  const partial = f.latestSession === FAILED || f.latestPlan === FAILED || f.pin === FAILED;
  const outcome: OversightOutcome = partial ? "partial" : days !== null && days > OVERSIGHT_FRESHNESS_POLICY.staleAfterDays ? "stale" : "ok";
  return sectionOf(outcome, data, asOf);
}

function supportsSection(f: SubjectOversightFacts): OversightSection<OversightSupports> {
  if (f.profile === FAILED && f.latestSession === FAILED && f.decision === FAILED) return unavailableSection();
  const session = f.latestSession === FAILED ? null : f.latestSession;
  const ledger = session?.supportLedger ?? null;
  const plan = f.latestPlan === FAILED ? null : f.latestPlan;
  const decision = f.decision === FAILED ? null : f.decision;
  const barriers = f.barriers === FAILED ? [] : f.barriers;
  const profile = f.profile === FAILED ? null : f.profile;
  // No session/plan yet (e.g. prepare refused for an access reason): the
  // approved revision's REQUIRED supports are still the adult's first fact.
  const requirements = ledger?.supports ?? plan?.supportRequirements ?? requiredFromProfile(profile);
  const readiness = ledger?.readiness ?? null;
  const items: OversightSupportItem[] = (requirements?.requirements ?? []).map((r) => {
    const d =
      readiness?.supports.find((s) => s.key === r.key) ??
      (!ledger && decision?.status === "blocked_recoverable" && decision.unavailableKeys.includes(r.key)
        ? { state: "unavailable", route: null, verification: "unverified", equivalent: null }
        : null);
    const report = ledger?.delivery?.[r.key as SupportKey] ?? null;
    return {
      key: r.key,
      label: r.label || supportLabel(r.key),
      level: r.level,
      authority: authorityClass(r.authorities, r.level, f.audience),
      outcome: supportOutcome(d, report, Boolean(ledger?.activeBarriers.includes(r.key as SupportKey))),
      lastReport: report ? { state: report.state, cause: report.cause, at: report.at } : null,
      equivalent: d?.equivalent ?? null,
    };
  });
  const domain = f.domain === FAILED ? null : f.domain;
  const profileStatus: OversightSupports["profileStatus"] = profile
    ? profile.status
    : "temporarily_unavailable";
  const data: OversightSupports = {
    profileStatus,
    profileVersion: profile && profile.status === "approved" ? profile.revision.profileVersion : null,
    pendingRevision: domain?.revisions?.proposed ?? null,
    readiness: readiness ? { status: readiness.status, reasonCodes: [...readiness.reasonCodes], recoveryActions: [...readiness.recoveryActions] } : null,
    items,
    unmappedRequired: (requirements?.unmappedRequired ?? []).map((u) => u.token),
    latestDecision: decision
      ? { boundary: decision.boundary, status: decision.status, unavailableKeys: decision.unavailableKeys, lessonSessionId: decision.lessonSessionId, at: decision.at }
      : null,
    accessBarriers: barriers,
  };
  const blockedNow = decisionBlocksNow(decision, session);
  const barrierOpen = (ledger?.activeBarriers.length ?? 0) > 0;
  const anyFailed = f.profile === FAILED || f.latestSession === FAILED || f.decision === FAILED || f.barriers === FAILED || profile?.status === "temporarily_unavailable";
  let outcome: OversightOutcome;
  if (blockedNow || barrierOpen) outcome = "unavailable_support";
  else if (anyFailed) outcome = "partial";
  else if (!session && !decision && items.length === 0 && profileStatus === "none_on_file") outcome = "no_data";
  else outcome = "ok";
  return sectionOf(outcome, data, decision?.at ?? session?.startedAt ?? null);
}

/** The governing revision's required supports, when no session/plan recorded them. */
function requiredFromProfile(profile: GoverningProfileLookup | null): ContractSupports | null {
  if (!profile || (profile.status !== "approved" && profile.status !== "none_on_file")) return null;
  const sources = profile.requiredAccommodationSources ?? [];
  if (sources.length === 0) return null;
  return resolveSupportRequirements({
    governingProfileStatus: profile.status,
    required: sources.map((a) => ({ token: a.accommodation, authority: a.authority })),
    measuredConstructs: [],
    offeredResponseMethods: [],
  });
}

/** A refusal is the current state unless a later evaluation served the subject. */
export function decisionBlocksNow(decision: DecisionFacts | null, session: LatestSessionFacts | null): boolean {
  if (!decision || decision.status !== "blocked_recoverable") return false;
  // Every boundary records a decision, so the latest one is the current
  // state — unless a session started after it (its own record was lost).
  if (session?.startedAt && decision.lessonSessionId !== session.id && new Date(session.startedAt).getTime() > new Date(decision.at).getTime()) {
    return false;
  }
  return true;
}

function evidenceSection(f: SubjectOversightFacts): OversightSection<OversightEvidence> {
  if (f.domain === FAILED) return unavailableSection();
  const d = f.domain;
  const counts = { independent: 0, guided: 0, supported: 0, accessBarrier: 0, unscored: 0 };
  let scoredOnTarget = 0;
  for (const row of d.ledger) {
    if (row.validity === "access_barrier") counts.accessBarrier += 1;
    else if (row.validity === "unscored") counts.unscored += 1;
    else if (row.independence === "independent") counts.independent += 1;
    else if (row.independence === "guided") counts.guided += 1;
    else counts.supported += 1;
    if (row.validity === "valid" && !row.isBridge) scoredOnTarget += row.attempted;
  }
  const line = (t: DomainDetail["independent"][number]) => ({
    skillId: t.skillId,
    standardCode: t.standardCode,
    isBridge: t.isBridge,
    independentItems: t.independentItems,
    helpedItems: t.supportedItems,
    lastAt: t.lastAt,
  });
  const lastEvidenceAt = d.summary.lastEvidenceAt;
  const age = ageDays(lastEvidenceAt, f.now);
  const freshness: OversightEvidence["freshness"] =
    age === null ? "none" : age > OVERSIGHT_FRESHNESS_POLICY.staleAfterDays ? "stale" : age > OVERSIGHT_FRESHNESS_POLICY.agingAfterDays ? "aging" : "fresh";
  const uncertainty: string[] = [];
  if (scoredOnTarget < OVERSIGHT_FRESHNESS_POLICY.minObservations) uncertainty.push("few_observations");
  if (freshness === "aging") uncertainty.push("evidence_aging");
  if (freshness === "stale") uncertainty.push("evidence_stale");
  if (counts.accessBarrier > 0) uncertainty.push("access_barriers_excluded");
  if (counts.guided + counts.supported > counts.independent && d.ledger.length > 0) uncertainty.push("mostly_helped");
  if (d.independent.length === 0 && d.ledger.length > 0) uncertainty.push("no_independent_demonstration_yet");
  const data: OversightEvidence = {
    independent: d.independent.map(line),
    helped: d.supported.map(line),
    counts,
    confidence: d.estimate.confidenceTier,
    evidenceClass: d.summary.evidenceClass,
    lastEvidenceAt,
    ageDays: age,
    freshness,
    uncertainty,
  };
  let outcome: OversightOutcome;
  if (d.ledger.length === 0 && d.sessions.length === 0) outcome = "no_data";
  else if (freshness === "stale") outcome = "stale";
  else if (scoredOnTarget < OVERSIGHT_FRESHNESS_POLICY.minObservations) outcome = "insufficient_evidence";
  else outcome = "ok";
  return sectionOf(outcome, data, lastEvidenceAt);
}

function adaptationSection(f: SubjectOversightFacts, gaps: OversightGap[] | null): OversightSection<OversightAdaptation> {
  if (f.domain === FAILED) return unavailableSection();
  const d = f.domain;
  const reasons = d.explanations
    .map((e) => ({
      decision: e.decision,
      summary: f.audience === "family" ? e.parentFacingSummary : e.teacherFacingSummary,
      at: e.createdAt,
      lessonSessionId: e.lessonSessionId,
    }))
    .filter((r) => typeof r.summary === "string" && r.summary.length > 0)
    .reverse()
    .slice(0, 5);
  const supportGap = gaps?.find((g) => g.kind === "support_unavailable" || g.kind === "access_barrier");
  const pendingReview = gaps?.find((g) => g.kind === "profile_pending_review");
  const due = d.nextChecks
    .filter((c) => c.dueAt !== null)
    .sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)))[0];
  let next: OversightAdaptation["nextAction"];
  if (supportGap) next = { kind: "resolve_support", labelKey: "oversight.next.resolve_support", dueAt: null, owner: f.audience === "teacher" ? "teacher" : "family" };
  else if (d.sessions.length === 0 && !d.target) next = { kind: "start_learning", labelKey: "oversight.next.start_learning", dueAt: null, owner: "learner" };
  else if (d.target && ((d.target.bridgeSkills?.length ?? 0) > 0 || d.target.targetStatus === "bridge_only")) {
    next = { kind: "bridge_prerequisite", labelKey: "oversight.next.bridge_prerequisite", dueAt: null, owner: "learner" };
  } else if (due && due.kind === "retention") next = { kind: "retention_check", labelKey: "oversight.next.retention_check", dueAt: due.dueAt, owner: "learner" };
  else if (due && due.kind === "transfer") next = { kind: "transfer_check", labelKey: "oversight.next.transfer_check", dueAt: due.dueAt, owner: "learner" };
  else if (due && due.kind === "entry_check") next = { kind: "entry_check", labelKey: "oversight.next.entry_check", dueAt: due.dueAt, owner: "learner" };
  else if (pendingReview) next = { kind: "await_review", labelKey: "oversight.next.await_review", dueAt: null, owner: "review" };
  else next = { kind: "continue_objective", labelKey: "oversight.next.continue_objective", dueAt: null, owner: "learner" };
  const data: OversightAdaptation = {
    reasons,
    nextAction: next,
    nextChecks: d.nextChecks.map((c) => ({ kind: c.kind, skillId: c.skillId, dueAt: c.dueAt, scheduled: false as const })),
  };
  const outcome: OversightOutcome = d.sessions.length === 0 && !d.target ? "no_data" : "ok";
  return sectionOf(outcome, data, reasons[0]?.at ?? null);
}

export function deriveGaps(f: SubjectOversightFacts): { gaps: OversightGap[]; partial: boolean } {
  const gaps: OversightGap[] = [];
  const add = (kind: OversightGapKind, key: string, since: string | null, detail: Record<string, unknown>, reviewPath?: OversightAction) => {
    const id = `${kind}:${key}`;
    gaps.push({ id, kind, since, detail, reviewPath: reviewPath ?? reviewRequestAction(f.learnerId, f.tutorSlug, id) });
  };
  const session = f.latestSession === FAILED ? null : f.latestSession;
  const decision = f.decision === FAILED ? null : f.decision;
  const plan = f.latestPlan === FAILED ? null : f.latestPlan;
  const ledger = session?.supportLedger ?? null;
  const profile = f.profile === FAILED ? null : f.profile;
  const revisionId = profile && profile.status === "approved" ? profile.revision.id : null;

  if (decisionBlocksNow(decision, session)) {
    add("support_unavailable", decision!.unavailableKeys.join("+") || "required", decision!.at, {
      supportKeys: decision!.unavailableKeys,
      reasonCodes: decision!.reasonCodes,
      boundary: decision!.boundary,
    });
  }
  for (const key of ledger?.activeBarriers ?? []) {
    const report = ledger?.delivery?.[key];
    add("access_barrier", key, report?.at ?? null, { supportKey: key, cause: report?.cause ?? null, lessonSessionId: session?.id ?? null });
  }
  const requirements = ledger?.supports ?? plan?.supportRequirements ?? null;
  for (const u of requirements?.unmappedRequired ?? []) {
    add("unmapped_required_support", u.token, null, { token: u.token, authority: f.audience === "teacher" && (u.authority === "parent" || u.authority === "therapist") ? null : u.authority });
  }
  for (const c of requirements?.conflicts ?? []) {
    add("support_conflict", c.key, null, { supportKey: c.key, conflict: c.kind, resolution: c.resolution });
  }
  if (plan && session && plan.lessonSessionId === session.id) {
    if (plan.contentSource === "authored_fallback" || plan.contentSource === "fallback") {
      add("content_gap", session.id, session.startedAt, { lessonSessionId: session.id, contentSource: plan.contentSource });
    }
    if (plan.contractVerdict === "unverified" || plan.contractVerdict === "nonconformant") {
      add("contract_unverified", session.id, session.startedAt, { lessonSessionId: session.id, verdict: plan.contractVerdict });
    }
  }
  const domain = f.domain === FAILED ? null : f.domain;
  if (domain?.revisions?.proposed) {
    const proposed = domain.revisions.proposed;
    add("profile_pending_review", String(proposed.revisionId ?? proposed.profileVersion), null, { profileVersion: proposed.profileVersion }, profileActions(f.learnerId, proposed.revisionId, f.caller, f.audience).find((a) => a.action === "review_profile_revision"));
  }
  if (profile && (profile.status === "authority_withdrawn" || profile.status === "temporarily_unavailable")) {
    add("profile_unavailable", profile.status, null, { profileStatus: profile.status }, f.audience === "family" ? profileActions(f.learnerId, revisionId, f.caller, f.audience)[0] : undefined);
  }
  const partial = f.latestSession === FAILED || f.decision === FAILED || f.latestPlan === FAILED || f.profile === FAILED || f.domain === FAILED;
  return { gaps, partial };
}

function recapSection(f: SubjectOversightFacts): OversightSection<OversightRecap> {
  if (f.recap === FAILED) return unavailableSection();
  const items: OversightRecapItem[] = f.recap.map((r) => ({
    kind: r.kind,
    format: r.format,
    status: r.status,
    reasonCode: r.reasonCode,
    playback: { state: r.playbackState, progressMs: r.progressMs, completedAt: r.completedAt, skippedAt: r.skippedAt },
    language: r.language,
    lessonSessionId: r.lessonSessionId,
    at: r.at,
  }));
  return sectionOf(items.length === 0 ? "no_data" : "ok", { countsAsLearningEvidence: false, items }, items[0]?.at ?? null);
}

/**
 * Roll the sections up into the card state (the most actionable meaningful
 * outcome). `primary` carry the learning facts (objective, supports,
 * evidence) and decide no-data; `auxiliary` (adaptation, gaps) are derived
 * from them and only contribute failures.
 */
export function rollUp(primary: Array<OversightSection<unknown>>, auxiliary: Array<OversightSection<unknown>> = []): OversightOutcome {
  const reasons = primary.map((s) => s.reason ?? "ok");
  const aux = auxiliary.map((s) => s.reason ?? "ok");
  const all = [...reasons, ...aux];
  if (all.every((r) => r === "service_unavailable")) return "service_unavailable";
  if (all.includes("unavailable_support")) return "unavailable_support";
  if (all.includes("service_unavailable") || all.includes("partial")) return "partial";
  if (reasons.includes("stale")) return "stale";
  if (reasons.includes("insufficient_evidence")) return "insufficient_evidence";
  if (reasons.every((r) => r === "no_data")) return "no_data";
  return "ok";
}

export function projectSubjectOversight(f: SubjectOversightFacts): SubjectOversight {
  const objective = objectiveSection(f);
  const supports = supportsSection(f);
  const evidence = evidenceSection(f);
  const derived = deriveGaps(f);
  const gaps = sectionOf<OversightGap[]>(derived.partial ? "partial" : "ok", derived.gaps);
  const adaptation = adaptationSection(f, derived.gaps);
  const recap = recapSection(f);
  const profile = f.profile === FAILED ? null : f.profile;
  const revisionId = profile && profile.status === "approved" ? profile.revision.id : null;
  const actions: OversightAction[] = [
    ...profileActions(f.learnerId, revisionId, f.caller, f.audience),
    ...instructionalActions(f.learnerId, f.tutorSlug, f.caller, f.audience),
  ];
  // The recap is engagement, not learning: it never moves the subject's state.
  const outcome = rollUp([objective, supports, evidence] as Array<OversightSection<unknown>>, [adaptation, gaps] as Array<OversightSection<unknown>>);
  return {
    version: ADULT_OVERSIGHT_VERSION,
    learnerId: f.learnerId,
    tutorSlug: f.tutorSlug,
    subject: f.subject,
    subjectKeys: subjectKeysForTutor(f.tutorSlug),
    audience: f.audience,
    state: OVERSIGHT_OUTCOME_STATE[outcome],
    ...(outcome === "ok" ? {} : { reason: outcome as Exclude<OversightOutcome, "ok"> }),
    objective,
    supports,
    evidence,
    adaptation,
    gaps,
    recap,
    actions,
    freshnessPolicy: OVERSIGHT_FRESHNESS_POLICY,
    generatedAt: f.now.toISOString(),
  };
}

export function subjectCardOf(o: SubjectOversight): OversightSubjectCard {
  return {
    tutorSlug: o.tutorSlug,
    subject: o.subject,
    state: o.state,
    ...(o.reason ? { reason: o.reason } : {}),
    objectiveText: o.objective.data?.objectiveText ?? null,
    lastActivityAt: o.objective.data?.contentServed?.servedAt ?? o.evidence.data?.lastEvidenceAt ?? null,
    openGaps: o.gaps.data?.length ?? 0,
    supportsStatus: o.supports.data?.readiness?.status ?? (o.supports.data?.latestDecision?.status ?? null),
    nextActionKind: o.adaptation.data?.nextAction.kind ?? null,
  };
}

/* ------------------------------- loaders -------------------------------- */

function verdictOf(conformance: unknown): OversightContentServed["contractVerdict"] {
  const c = conformance as { hardFailure?: boolean; fullyVerified?: boolean } | null;
  if (!c || typeof c !== "object") return "not_evaluated";
  if (c.hardFailure) return "nonconformant";
  return c.fullyVerified ? "conformant" : "unverified";
}

export async function loadLatestSessionFacts(
  db: any,
  args: { tenantId: string; learnerId: string; tutorSku: string },
): Promise<{ session: LatestSessionFacts | null; plan: LatestPlanFacts | null }> {
  const [row] = await db
    .select({
      id: lessonSessions.id,
      status: lessonSessions.status,
      startedAt: lessonSessions.startedAt,
      completedAt: lessonSessions.completedAt,
      contentSource: lessonSessions.contentSource,
      sessionData: lessonSessions.sessionData,
    })
    .from(lessonSessions)
    .where(and(eq(lessonSessions.learnerId, args.learnerId), eq(lessonSessions.tenantId, args.tenantId), eq(lessonSessions.tutorSku, args.tutorSku)))
    .orderBy(desc(lessonSessions.startedAt))
    .limit(1);
  if (!row) return { session: null, plan: null };
  const shell = (row.sessionData as { lessonShell?: Record<string, any> } | null)?.lessonShell ?? null;
  const session: LatestSessionFacts = {
    id: row.id,
    status: row.status ?? null,
    startedAt: iso(row.startedAt),
    completedAt: iso(row.completedAt),
    contentSource: row.contentSource ?? null,
    templateId: typeof shell?.templateId === "string" ? shell.templateId : null,
    lessonVersion: typeof shell?.lessonVersion === "number" ? shell.lessonVersion : null,
    lessonTitle: typeof shell?.lesson?.title === "string" ? shell.lesson.title : null,
    supportLedger: (shell?.supportLedger ?? null) as SessionSupportLedger | null,
  };
  const [plan] = await db
    .select({
      lessonSessionId: adaptiveLessonPlans.lessonSessionId,
      createdAt: adaptiveLessonPlans.createdAt,
      contentSource: adaptiveLessonPlans.contentSource,
      supportRequirements: adaptiveLessonPlans.supportRequirements,
      contractConformance: adaptiveLessonPlans.contractConformance,
    })
    .from(adaptiveLessonPlans)
    .where(and(eq(adaptiveLessonPlans.lessonSessionId, row.id), eq(adaptiveLessonPlans.tenantId, args.tenantId)))
    .orderBy(desc(adaptiveLessonPlans.createdAt))
    .limit(1);
  return {
    session,
    plan: plan
      ? {
          lessonSessionId: plan.lessonSessionId,
          createdAt: iso(plan.createdAt),
          contentSource: plan.contentSource ?? null,
          supportRequirements: (plan.supportRequirements ?? null) as ContractSupports | null,
          contractVerdict: verdictOf(plan.contractConformance),
        }
      : null,
  };
}

export async function loadLatestDecision(db: any, args: { tenantId: string; learnerId: string; tutorSlug: string }): Promise<DecisionFacts | null> {
  const [row] = await db
    .select()
    .from(lessonSupportDecisions)
    .where(and(eq(lessonSupportDecisions.learnerId, args.learnerId), eq(lessonSupportDecisions.tenantId, args.tenantId), eq(lessonSupportDecisions.tutorSlug, args.tutorSlug)))
    .orderBy(desc(lessonSupportDecisions.createdAt))
    .limit(1);
  if (!row) return null;
  return {
    boundary: row.boundary,
    status: row.status,
    unavailableKeys: (row.unavailableKeys as string[]) ?? [],
    reasonCodes: (row.reasonCodes as string[]) ?? [],
    lessonSessionId: row.lessonSessionId ?? null,
    at: iso(row.createdAt)!,
  };
}

export async function loadBarriers(
  db: any,
  args: { tenantId: string; learnerId: string; sessionIds: string[]; now: Date },
): Promise<Array<{ kind: string; at: string; lessonSessionId: string | null }>> {
  if (args.sessionIds.length === 0) return [];
  const since = new Date(args.now.getTime() - BARRIER_WINDOW_DAYS * DAY_MS);
  const rows = await db
    .select({ kind: accessBarrierEvents.barrierKind, at: accessBarrierEvents.occurredAt, sessionId: accessBarrierEvents.sessionId })
    .from(accessBarrierEvents)
    .where(
      and(
        eq(accessBarrierEvents.learnerId, args.learnerId),
        eq(accessBarrierEvents.tenantId, args.tenantId),
        inArray(accessBarrierEvents.sessionId, args.sessionIds),
        gte(accessBarrierEvents.occurredAt, since),
      ),
    )
    .orderBy(desc(accessBarrierEvents.occurredAt))
    .limit(50);
  return (rows as Array<{ kind: string; at: Date; sessionId: string | null }>).map((r) => ({ kind: r.kind, at: iso(r.at)!, lessonSessionId: r.sessionId }));
}

export async function recentSessionIds(db: any, args: { tenantId: string; learnerId: string; tutorSku: string; limit: number }): Promise<string[]> {
  const rows = await db
    .select({ id: lessonSessions.id })
    .from(lessonSessions)
    .where(and(eq(lessonSessions.learnerId, args.learnerId), eq(lessonSessions.tenantId, args.tenantId), eq(lessonSessions.tutorSku, args.tutorSku)))
    .orderBy(desc(lessonSessions.startedAt))
    .limit(args.limit);
  return (rows as Array<{ id: string }>).map((r) => r.id);
}

export async function loadRecapRows(db: any, args: { tenantId: string; learnerId: string; sessionIds: string[] }): Promise<RecapRow[]> {
  if (args.sessionIds.length === 0) return [];
  const [quick, requests] = await Promise.all([
    db
      .select({
        sessionId: lessonSessionExplainers.lessonSessionId,
        playbackState: lessonSessionExplainers.playbackState,
        progressMs: lessonSessionExplainers.progressMs,
        completedAt: lessonSessionExplainers.completedAt,
        skippedAt: lessonSessionExplainers.skippedAt,
        createdAt: lessonSessionExplainers.createdAt,
        language: lessonExplainerAssets.locale,
      })
      .from(lessonSessionExplainers)
      .leftJoin(lessonExplainerAssets, eq(lessonExplainerAssets.id, lessonSessionExplainers.assetId))
      .where(and(inArray(lessonSessionExplainers.lessonSessionId, args.sessionIds), eq(lessonSessionExplainers.tenantId, args.tenantId))),
    db
      .select({
        sessionId: lessonSessionExplanationRequests.lessonSessionId,
        purpose: lessonSessionExplanationRequests.purpose,
        format: lessonSessionExplanationRequests.format,
        status: lessonSessionExplanationRequests.status,
        reasonCode: lessonSessionExplanationRequests.reasonCode,
        playbackState: lessonSessionExplanationRequests.playbackState,
        progressMs: lessonSessionExplanationRequests.progressMs,
        completedAt: lessonSessionExplanationRequests.completedAt,
        skippedAt: lessonSessionExplanationRequests.skippedAt,
        createdAt: lessonSessionExplanationRequests.createdAt,
        language: lessonExplainerAssets.locale,
      })
      .from(lessonSessionExplanationRequests)
      .leftJoin(lessonExplainerAssets, eq(lessonExplainerAssets.id, lessonSessionExplanationRequests.assetId))
      .where(
        and(
          inArray(lessonSessionExplanationRequests.lessonSessionId, args.sessionIds),
          eq(lessonSessionExplanationRequests.learnerId, args.learnerId),
          eq(lessonSessionExplanationRequests.tenantId, args.tenantId),
        ),
      ),
  ]);
  const rows: RecapRow[] = [
    ...(quick as any[]).map((q) => ({
      kind: "quick_preview" as const,
      format: "quick" as const,
      status: "offered" as const,
      reasonCode: null,
      playbackState: q.playbackState,
      progressMs: q.progressMs ?? null,
      completedAt: iso(q.completedAt),
      skippedAt: iso(q.skippedAt),
      language: q.language ?? null,
      lessonSessionId: q.sessionId,
      at: iso(q.createdAt),
    })),
    ...(requests as any[]).map((r) => ({
      kind: (r.purpose === "preview" ? "expanded_preview" : r.purpose) as RecapRow["kind"],
      format: r.format as RecapRow["format"],
      status: (r.status === "ready" ? "offered" : r.status) as RecapRow["status"],
      reasonCode: r.reasonCode ?? null,
      playbackState: r.playbackState,
      progressMs: r.progressMs ?? null,
      completedAt: iso(r.completedAt),
      skippedAt: iso(r.skippedAt),
      language: r.status === "ready" ? r.language ?? null : null,
      lessonSessionId: r.sessionId,
      at: iso(r.createdAt),
    })),
  ];
  return rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

export async function loadTeacherPin(db: any, args: { tenantId: string; learnerId: string; tutorSlug: string }): Promise<{ objectiveId: string; pinnedAt: string | null } | null> {
  const [row] = await db
    .select({ objectiveId: teacherObjectivePins.objectiveId, pinnedAt: teacherObjectivePins.pinnedAt })
    .from(teacherObjectivePins)
    .where(and(eq(teacherObjectivePins.learnerId, args.learnerId), eq(teacherObjectivePins.tenantId, args.tenantId), eq(teacherObjectivePins.tutorSlug, args.tutorSlug)))
    .limit(1);
  return row ? { objectiveId: row.objectiveId, pinnedAt: iso(row.pinnedAt) } : null;
}

/** Corrections that touched this learner's records: pending (in progress) or applied (closed). */
export async function loadCorrections(db: any, args: { tenantId: string; learnerId: string }): Promise<OversightCorrection[]> {
  const rows = await db
    .select({
      incidentId: learningCorrectionIncidents.id,
      status: learningCorrectionIncidents.status,
      adultExplanation: learningCorrectionIncidents.adultExplanation,
      updatedAt: learningCorrectionIncidents.updatedAt,
    })
    .from(learningCorrectionImpactRecords)
    .innerJoin(learningCorrectionIncidents, eq(learningCorrectionIncidents.id, learningCorrectionImpactRecords.incidentId))
    .where(
      and(
        eq(learningCorrectionImpactRecords.learnerId, args.learnerId),
        eq(learningCorrectionImpactRecords.tenantId, args.tenantId),
        inArray(learningCorrectionImpactRecords.classification, ["known_affected", "uncertain_lineage"]),
        isNotNull(learningCorrectionIncidents.status),
      ),
    )
    .limit(200);
  const byIncident = new Map<string, OversightCorrection>();
  for (const r of rows as Array<{ incidentId: string; status: string; adultExplanation: string | null; updatedAt: Date | null }>) {
    if (r.status === "cancelled" || byIncident.has(r.incidentId)) continue;
    byIncident.set(r.incidentId, {
      incidentId: r.incidentId,
      status: r.status === "closed" ? "applied" : "pending",
      adultExplanation: r.adultExplanation,
      at: iso(r.updatedAt),
    });
  }
  return [...byIncident.values()];
}

/* --------------------------- class exceptions --------------------------- */

export function classExceptionsFrom(args: {
  classroomId: string;
  roster: Array<{ learnerId: string; displayName: string }>;
  perLearner: Map<string, Read<Array<{ kind: OversightGapKind | "evidence_stale"; tutorSlug: string; since: string | null }>>>;
  now: Date;
}): ClassOversightExceptions {
  const learners: ClassOversightExceptions["learners"] = [];
  const unavailable: ClassOversightExceptions["unavailable"] = [];
  for (const r of args.roster) {
    const facts = args.perLearner.get(r.learnerId);
    if (facts === FAILED || facts === undefined) {
      unavailable.push({ learnerId: r.learnerId, reason: "service_unavailable" });
      continue;
    }
    learners.push({ learnerId: r.learnerId, displayName: r.displayName, exceptions: facts });
  }
  return { version: ADULT_OVERSIGHT_VERSION, classroomId: args.classroomId, ordering: "display_name", learners, unavailable, generatedAt: args.now.toISOString() };
}
