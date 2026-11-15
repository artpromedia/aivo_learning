/**
 * Adult oversight routes — `adult-oversight/1` (Profile Visibility & Recap
 * pack, Prompt 1 §6; P18–P20). Contract: @aivo/lesson-shell oversight-wire.ts.
 *
 *   GET  /api/learning/learners/:learnerId/oversight
 *        Per-subject cards + corrections that touched the learner.
 *   GET  /api/learning/learners/:learnerId/oversight/:tutorSlug
 *        One subject: objective + content served, required/delivered
 *        supports, independent vs helped evidence with uncertainty and
 *        freshness, adaptation reason + next action, open gaps with review
 *        paths, recap (never evidence), permitted actions.
 *   POST /api/learning/learners/:learnerId/oversight/:tutorSlug/review-requests
 *        { gapId } → hands an OPEN gap to the human support-case owner
 *        (recommendation-svc). Never amends a profile or an objective.
 *   GET  /api/learning/classes/:classroomId/oversight/exceptions
 *        Teacher: actionable support/access/content exceptions for the class
 *        roster, in roster order — never ranked, no clinical detail.
 *
 * Authorization: tenant + an active ADULT relationship (guardian,
 * caregiver, teacher, therapist) through the canonical relationship gate;
 * a learner's own token, an unrelated same-tenant adult and another tenant
 * are refused with the service's typed envelope. The relationship decides
 * the audience trimming and which actions are permitted.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { adaptiveLessonPlans, lessonSessions, lessonSupportDecisions } from "@aivo/db";
import { ALL_TUTOR_KEYS, TUTOR_KEY_TO_SKU, isTutorKey, type TutorKey } from "@aivo/billing-entitlements";
import {
  getTutorShell,
  type LearnerOversight,
  type OversightCorrection,
  type OversightGapKind,
  type OversightReviewRequestResponse,
  type OversightSubjectCard,
} from "@aivo/lesson-shell";
import { SUBJECT_ACCESS_POLICY } from "@aivo/pedagogy";
import { canonicalSubjectKey } from "@aivo/scoring";
import { callInternalService } from "@aivo/security";
import { refuse, requireLearnerRelationshipAccess, type AuthorizedLearnerScope } from "../lib/learning-experience.js";
import { emitLessonAudit } from "../lib/audit.js";
import { buildDomainDetail } from "../services/adaptive-domain-view.js";
import { lookupGoverningProfile } from "../services/governing-profile-lookup.js";
import { createDomainInputLoaders } from "./adaptive.js";
import { requireClassTeacherAccess } from "./classroom-live.js";
import { classroomRoster } from "../services/classroom/authority.js";
import type { SessionSupportLedger } from "../services/support-delivery.js";
import {
  FAILED,
  OVERSIGHT_FRESHNESS_POLICY,
  OVERSIGHT_RELATIONSHIPS,
  attempt,
  audienceFor,
  classExceptionsFrom,
  decisionBlocksNow,
  deriveGaps,
  loadBarriers,
  loadCorrections,
  loadLatestDecision,
  loadLatestSessionFacts,
  loadRecapRows,
  loadTeacherPin,
  projectSubjectOversight,
  recentSessionIds,
  sectionOf,
  subjectCardOf,
  type DecisionFacts,
  type LatestSessionFacts,
  type Read,
  type SubjectOversightFacts,
} from "../services/adult-oversight.js";
import { learningRouteLog } from "../lib/route-log.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
const RECAP_SESSIONS = 5;
const STALE_MS = OVERSIGHT_FRESHNESS_POLICY.staleAfterDays * 86_400_000;

/* --------------------------- support-case seam -------------------------- */

export type OversightCaseOpener = (req: {
  tenantId: string;
  learnerId: string;
  schoolId: string | null;
  subjectKey: string | null;
  category: "access_failure" | "unresolved_conflict" | "nonclinical_support_need";
  idempotencyKey: string;
}) => Promise<{ status: "opened" | "merged"; caseId: string | null } | { status: "unavailable"; reason: string }>;

const defaultCaseOpener: OversightCaseOpener = async (req) => {
  const base = process.env.RECOMMENDATION_SVC_URL;
  if (!base) return { status: "unavailable", reason: "support_service_not_configured" };
  const result = await callInternalService<{ case?: { id?: string }; created?: boolean }>({
    serviceName: "learning-svc",
    audience: "recommendation-svc",
    tenantId: req.tenantId,
    idempotencyKey: req.idempotencyKey,
    url: `${base.replace(/\/$/, "")}/api/support-cases/signals`,
    method: "POST",
    retries: 1,
    timeoutMs: 4000,
    body: {
      tenantId: req.tenantId,
      learnerId: req.learnerId,
      schoolId: req.schoolId,
      category: req.category,
      subjectKey: req.subjectKey,
      skillId: null,
      evidence: { findingIds: [], observationIds: [], recommendationIds: [] },
      urgency: "routine",
    },
    parse: (json) => {
      const body = json as { data?: { case?: { id?: string }; created?: boolean }; case?: { id?: string }; created?: boolean };
      return (body?.data ?? body) as { case?: { id?: string }; created?: boolean };
    },
  });
  if (!result.ok) return { status: "unavailable", reason: result.status ? `support_service_${result.status}` : "support_service_unreachable" };
  return { status: result.data?.created ? "opened" : "merged", caseId: result.data?.case?.id ?? null };
};

let caseOpener: OversightCaseOpener = defaultCaseOpener;
/** Test seam: the support-case owner client. */
export function setOversightCaseOpenerForTests(opener: OversightCaseOpener | null): void {
  caseOpener = opener ?? defaultCaseOpener;
}

const GAP_CATEGORY: Partial<Record<OversightGapKind, "access_failure" | "unresolved_conflict" | "nonclinical_support_need">> = {
  support_unavailable: "access_failure",
  access_barrier: "access_failure",
  unmapped_required_support: "unresolved_conflict",
  support_conflict: "unresolved_conflict",
  profile_unavailable: "unresolved_conflict",
  content_gap: "nonclinical_support_need",
  contract_unverified: "nonclinical_support_need",
};

/* ------------------------------- routes --------------------------------- */

export function registerAdultOversightRoutes(app: FastifyInstance, db: any): void {
  const loaders = createDomainInputLoaders(db);

  async function scopeFor(request: any, reply: any, learnerId: string): Promise<{ scope: AuthorizedLearnerScope; audience: NonNullable<ReturnType<typeof audienceFor>> } | null> {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, learnerId, OVERSIGHT_RELATIONSHIPS);
    if (!scope) return null;
    const audience = audienceFor(scope.relationship);
    if (!audience) {
      refuse(reply, 403, "relationship_required", "oversight is for the learner's adults");
      return null;
    }
    return { scope, audience };
  }

  async function subjectFacts(
    scope: AuthorizedLearnerScope,
    audience: NonNullable<ReturnType<typeof audienceFor>>,
    tutorKey: TutorKey,
    now: Date,
    shared: { profile: Read<any>; gradeLevel: string | null },
    log: { warn: (o: unknown, m: string) => void },
  ): Promise<SubjectOversightFacts> {
    const shell = getTutorShell(tutorKey)!;
    const sku = TUTOR_KEY_TO_SKU[tutorKey];
    const base = { tenantId: scope.tenantId, learnerId: scope.learnerId };
    const [domain, latest, decision, pin, sessionIds] = await Promise.all([
      attempt(async () => buildDomainDetail(await loaders.loadDomainInputs({ tenantId: scope.tenantId }, scope.learnerId, tutorKey, now, { learnerGradeLevel: shared.gradeLevel })), log, "domain"),
      attempt(() => loadLatestSessionFacts(db, { ...base, tutorSku: sku }), log, "latest_session"),
      attempt(() => loadLatestDecision(db, { ...base, tutorSlug: tutorKey }), log, "decision"),
      attempt(() => loadTeacherPin(db, { ...base, tutorSlug: tutorKey }), log, "pin"),
      attempt(() => recentSessionIds(db, { ...base, tutorSku: sku, limit: RECAP_SESSIONS }), log, "session_ids"),
    ]);
    const [barriers, recap] = sessionIds === FAILED
      ? [FAILED, FAILED] as const
      : await Promise.all([
          attempt(() => loadBarriers(db, { ...base, sessionIds, now }), log, "barriers"),
          attempt(() => loadRecapRows(db, { ...base, sessionIds }), log, "recap"),
        ]);
    return {
      learnerId: scope.learnerId,
      tutorSlug: tutorKey,
      subject: shell.subject,
      audience,
      caller: { relationship: scope.relationship, role: scope.caller.role },
      now,
      domain,
      latestSession: latest === FAILED ? FAILED : latest.session,
      latestPlan: latest === FAILED ? FAILED : latest.plan,
      profile: shared.profile,
      decision,
      barriers,
      recap,
      pin,
    };
  }

  async function sharedFacts(scope: AuthorizedLearnerScope, log: { warn: (o: unknown, m: string) => void }) {
    const [profile, gradeLevel] = await Promise.all([
      attempt(() => lookupGoverningProfile(db, { tenantId: scope.tenantId, learnerId: scope.learnerId }), log, "profile"),
      loaders.learnerGradeLevelOf(scope.learnerId).catch(() => null),
    ]);
    return { profile, gradeLevel };
  }

  app.get("/api/learning/learners/:learnerId/oversight", {
    schema: {
      tags: ["Oversight"],
      operationId: "getLearnerOversight",
      summary: "Adult oversight: per-subject cards (objective, supports, evidence state, open gaps, next action) and corrections",
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const gate = await scopeFor(request, reply, learnerId);
    if (!gate) return;
    const now = new Date();
    const shared = await sharedFacts(gate.scope, learningRouteLog.logger);
    const cards = [];
    let failedSubjects = 0;
    for (let i = 0; i < ALL_TUTOR_KEYS.length; i += 4) {
      const batch = await Promise.all(
        ALL_TUTOR_KEYS.slice(i, i + 4).map(async (key) => {
          try {
            return subjectCardOf(projectSubjectOversight(await subjectFacts(gate.scope, gate.audience, key, now, shared, learningRouteLog.logger)));
          } catch (err) {
            learningRouteLog.logger.warn({ event: "adult_oversight.subject_failed", tutorSlug: key, err }, "oversight subject projection failed");
            failedSubjects += 1;
            return null;
          }
        }),
      );
      cards.push(...batch.filter((c): c is NonNullable<typeof c> => c !== null));
    }
    const corrections = await attempt(() => loadCorrections(db, { tenantId: gate.scope.tenantId, learnerId }), learningRouteLog.logger, "corrections");
    const body: LearnerOversight = {
      version: "adult-oversight/1",
      learnerId,
      audience: gate.audience,
      subjects:
        failedSubjects === ALL_TUTOR_KEYS.length
          ? sectionOf<OversightSubjectCard[]>("service_unavailable", null)
          : sectionOf(failedSubjects > 0 ? "partial" : cards.every((c) => c.reason === "no_data") ? "no_data" : "ok", cards, now.toISOString()),
      corrections: corrections === FAILED ? sectionOf<OversightCorrection[]>("service_unavailable", null) : sectionOf(corrections.length === 0 ? "no_data" : "ok", corrections),
      freshnessPolicy: OVERSIGHT_FRESHNESS_POLICY,
      generatedAt: now.toISOString(),
    };
    return body;
  });

  app.get("/api/learning/learners/:learnerId/oversight/:tutorSlug", {
    schema: {
      tags: ["Oversight"],
      operationId: "getSubjectOversight",
      summary: "Adult oversight of one subject from persisted facts, each section in its own data-state envelope",
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, tutorSlug } = request.params as { learnerId: string; tutorSlug: string };
    if (!isTutorKey(tutorSlug)) return refuse(reply, 404, "unknown_tutor", "unknown subject tutor");
    const gate = await scopeFor(request, reply, learnerId);
    if (!gate) return;
    const now = new Date();
    const shared = await sharedFacts(gate.scope, learningRouteLog.logger);
    const oversight = projectSubjectOversight(await subjectFacts(gate.scope, gate.audience, tutorSlug, now, shared, learningRouteLog.logger));
    await emitLessonAudit({
      db, request, eventType: "OVERSIGHT_SUBJECT_READ", tenantId: gate.scope.tenantId, learnerId,
      resourceType: "learner_oversight", resourceId: learnerId,
      details: { tutorSlug, audience: gate.audience, relationship: gate.scope.relationship, state: oversight.state },
    });
    return oversight;
  });

  app.post("/api/learning/learners/:learnerId/oversight/:tutorSlug/review-requests", {
    schema: {
      tags: ["Oversight"],
      operationId: "requestOversightReview",
      summary: "Hand an open support/access/content gap to the human support-case owner (never amends a profile)",
      body: LOOSE,
      response: { 200: LOOSE, 201: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, tutorSlug } = request.params as { learnerId: string; tutorSlug: string };
    if (!isTutorKey(tutorSlug)) return refuse(reply, 404, "unknown_tutor", "unknown subject tutor");
    const gapId = String(((request.body ?? {}) as { gapId?: unknown }).gapId ?? "");
    if (!gapId || gapId.length > 200) return refuse(reply, 400, "gap_id_required", "gapId is required");
    const gate = await scopeFor(request, reply, learnerId);
    if (!gate) return;
    // The requesting adult, recorded on the audit event (never on the case body).
    const caller = gate.scope.caller;
    const now = new Date();
    const shared = await sharedFacts(gate.scope, learningRouteLog.logger);
    const facts = await subjectFacts(gate.scope, gate.audience, tutorSlug, now, shared, learningRouteLog.logger);
    const { gaps, partial } = deriveGaps(facts);
    const gap = gaps.find((g) => g.id === gapId);
    if (!gap) {
      if (partial) return refuse(reply, 503, "oversight_facts_unavailable", "the gap could not be re-checked right now", { retryable: true });
      return refuse(reply, 409, "gap_not_open", "this gap is no longer open", { recovery: { action: "refresh_oversight" } });
    }
    const category = GAP_CATEGORY[gap.kind];
    if (!category) {
      return refuse(reply, 409, "gap_has_own_review_path", "this gap is reviewed through its own route", { reviewPath: gap.reviewPath });
    }
    const subjectKey = canonicalSubjectKey(facts.subject) ?? null;
    const outcome = await caseOpener({
      tenantId: gate.scope.tenantId,
      learnerId,
      schoolId: gate.scope.learner.schoolId ?? null,
      subjectKey,
      category,
      idempotencyKey: `oversight-review:${learnerId}:${tutorSlug}:${gapId}`.slice(0, 200),
    }).catch((err: unknown) => ({ status: "unavailable" as const, reason: `support_service_error:${String(err).slice(0, 60)}` }));
    await emitLessonAudit({
      db, request, eventType: "OVERSIGHT_REVIEW_REQUESTED", tenantId: gate.scope.tenantId, learnerId,
      resourceType: "learner_oversight", resourceId: learnerId,
      details: { tutorSlug, gapId, gapKind: gap.kind, category, outcome: outcome.status, relationship: gate.scope.relationship, requestedBy: caller.sub, requestedByRole: caller.role },
    });
    const body: OversightReviewRequestResponse = {
      version: "adult-oversight/1",
      gapId,
      status: outcome.status,
      caseId: outcome.status === "unavailable" ? null : outcome.caseId,
      reason: outcome.status === "unavailable" ? outcome.reason : null,
    };
    if (outcome.status === "unavailable") return reply.code(503).send(body);
    return reply.code(outcome.status === "opened" ? 201 : 200).send(body);
  });

  app.get("/api/learning/classes/:classroomId/oversight/exceptions", {
    schema: {
      tags: ["Oversight"],
      operationId: "getClassOversightExceptions",
      summary: "Teacher: actionable support/access/content exceptions for the class roster (roster order, no clinical detail)",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { classroomId } = request.params as { classroomId: string };
    const scope = await requireClassTeacherAccess(db, request, reply, classroomId);
    if (!scope) return;
    const now = new Date();
    const roster = await classroomRoster(db, scope.classroom);
    const tutors = tutorsForClassSubject(scope.classroom.subject);
    const perLearner = new Map<string, Read<Array<{ kind: OversightGapKind | "evidence_stale"; tutorSlug: string; since: string | null }>>>();
    for (const r of roster) {
      perLearner.set(r.learnerId, await attempt(() => learnerExceptions(db, { tenantId: scope.classroom.tenantId, learnerId: r.learnerId, tutors, now }), learningRouteLog.logger, "class_exceptions"));
    }
    await emitLessonAudit({
      db, request, eventType: "OVERSIGHT_CLASS_EXCEPTIONS_READ", tenantId: scope.classroom.tenantId, learnerId: "",
      resourceType: "classroom", resourceId: scope.classroom.id,
      details: { role: scope.role, rosterCount: roster.length, tutors },
    });
    return classExceptionsFrom({ classroomId: scope.classroom.id, roster, perLearner, now });
  });
}

/** A subject class sees its own subject's tutors; an unscoped class sees all. */
export function tutorsForClassSubject(subject: string | null | undefined): TutorKey[] {
  if (!subject) return [...ALL_TUTOR_KEYS];
  const s = subject.trim().toLowerCase();
  const key = canonicalSubjectKey(s);
  const tutors = SUBJECT_ACCESS_POLICY.filter((r) => r.slug === s || r.planDomain === s || (key !== null && r.subjectKey === key)).map((r) => r.tutorKey);
  const valid = [...new Set(tutors)].filter((t): t is TutorKey => isTutorKey(t));
  return valid.length > 0 ? valid : [...ALL_TUTOR_KEYS];
}

/** Lightweight per-learner exception facts for the class view (same rules as the subject gaps). */
async function learnerExceptions(
  db: any,
  args: { tenantId: string; learnerId: string; tutors: TutorKey[]; now: Date },
): Promise<Array<{ kind: OversightGapKind | "evidence_stale"; tutorSlug: string; since: string | null }>> {
  const skus = args.tutors.map((t) => TUTOR_KEY_TO_SKU[t]);
  const skuToTutor = new Map(args.tutors.map((t) => [TUTOR_KEY_TO_SKU[t] as string, t]));
  const [sessions, decisions] = await Promise.all([
    db
      .select({ id: lessonSessions.id, tutorSku: lessonSessions.tutorSku, startedAt: lessonSessions.startedAt, sessionData: lessonSessions.sessionData })
      .from(lessonSessions)
      .where(and(eq(lessonSessions.learnerId, args.learnerId), eq(lessonSessions.tenantId, args.tenantId), inArray(lessonSessions.tutorSku, skus)))
      .orderBy(desc(lessonSessions.startedAt))
      .limit(60),
    db
      .select()
      .from(lessonSupportDecisions)
      .where(
        and(
          eq(lessonSupportDecisions.learnerId, args.learnerId),
          eq(lessonSupportDecisions.tenantId, args.tenantId),
          inArray(lessonSupportDecisions.tutorSlug, args.tutors),
          gte(lessonSupportDecisions.createdAt, new Date(args.now.getTime() - STALE_MS)),
        ),
      )
      .orderBy(desc(lessonSupportDecisions.createdAt))
      .limit(60),
  ]);
  const latestSession = new Map<string, any>();
  for (const s of sessions as any[]) {
    const t = skuToTutor.get(s.tutorSku);
    if (t && !latestSession.has(t)) latestSession.set(t, s);
  }
  const latestDecision = new Map<string, any>();
  for (const d of decisions as any[]) if (!latestDecision.has(d.tutorSlug)) latestDecision.set(d.tutorSlug, d);
  const sessionIds = [...latestSession.values()].map((s) => s.id);
  const plans = sessionIds.length
    ? await db
        .select({ lessonSessionId: adaptiveLessonPlans.lessonSessionId, contentSource: adaptiveLessonPlans.contentSource })
        .from(adaptiveLessonPlans)
        .where(and(inArray(adaptiveLessonPlans.lessonSessionId, sessionIds), eq(adaptiveLessonPlans.tenantId, args.tenantId)))
    : [];
  const planBySession = new Map((plans as any[]).map((p) => [p.lessonSessionId, p]));
  const out: Array<{ kind: OversightGapKind | "evidence_stale"; tutorSlug: string; since: string | null }> = [];
  for (const tutor of args.tutors) {
    const s = latestSession.get(tutor) ?? null;
    const ledger = (s?.sessionData?.lessonShell?.supportLedger ?? null) as SessionSupportLedger | null;
    const sessionFacts: LatestSessionFacts | null = s
      ? { id: s.id, status: null, startedAt: new Date(s.startedAt).toISOString(), completedAt: null, contentSource: null, templateId: null, lessonVersion: null, lessonTitle: null, supportLedger: ledger }
      : null;
    const d = latestDecision.get(tutor);
    const decision: DecisionFacts | null = d
      ? { boundary: d.boundary, status: d.status, unavailableKeys: d.unavailableKeys ?? [], reasonCodes: d.reasonCodes ?? [], lessonSessionId: d.lessonSessionId ?? null, at: new Date(d.createdAt).toISOString() }
      : null;
    if (decisionBlocksNow(decision, sessionFacts)) out.push({ kind: "support_unavailable", tutorSlug: tutor, since: decision!.at });
    if ((ledger?.activeBarriers.length ?? 0) > 0) out.push({ kind: "access_barrier", tutorSlug: tutor, since: sessionFacts!.startedAt });
    if ((ledger?.supports.unmappedRequired.length ?? 0) > 0) out.push({ kind: "unmapped_required_support", tutorSlug: tutor, since: sessionFacts!.startedAt });
    const plan = s ? planBySession.get(s.id) : null;
    if (plan && (plan.contentSource === "authored_fallback" || plan.contentSource === "fallback")) out.push({ kind: "content_gap", tutorSlug: tutor, since: sessionFacts!.startedAt });
    if (s && args.now.getTime() - new Date(s.startedAt).getTime() > STALE_MS) out.push({ kind: "evidence_stale", tutorSlug: tutor, since: sessionFacts!.startedAt });
  }
  return out;
}
