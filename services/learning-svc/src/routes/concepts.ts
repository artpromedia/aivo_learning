/**
 * Concept intake + adaptive read models (Child-Profile Adaptive Teaching
 * pack, Oct 2026 — prompts B3, F7 inputs, R1 "free-form concept request").
 *
 *   POST /api/learning/learners/:learnerId/concepts/resolve
 *       {text, tutorSlug?} → resolved | ambiguous | unresolved | 400 invalid.
 *       resolved   — the concept, whether reviewed content exists and may
 *                    serve, whether a concept entry check exists, and the
 *                    next permitted action (prepare with conceptId);
 *       ambiguous  — the minimum clarification ("cells": living things vs
 *                    battery); NOTHING durable changes until one is picked;
 *       unresolved — a tenant-scoped, de-duplicated coverage request is
 *                    recorded (no learner identity on it) and the learner
 *                    gets an honest "not available yet" — no standard,
 *                    graph, assessment or badge is fabricated.
 *       The request text is untrusted task content: normalized and matched,
 *       never followed as an instruction, never logged raw.
 *
 *   GET  /api/learning/learners/:learnerId/adaptive/frontiers
 *       Adult read model: the persisted prerequisite frontiers (what is
 *       known, what is a gap, what is still unknown/unresolved, the return
 *       path to each goal, and the spent budget).
 *   GET  /api/learning/learners/:learnerId/adaptive/revisions?sessionId=
 *       Adult read model: what was retaught and why (lesson-shell plan
 *       revisions with the adult explanation, support class and evidence
 *       effect).
 *
 * Learner-scoped via requireLearnerAccess; the two read models are adult
 * surfaces and refuse learner callers.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  conceptCoverageRequests,
  learnerPrerequisiteFrontiers,
  lessonShellPlanRevisions,
} from "@aivo/db";
import { resolveConceptRequest } from "@aivo/pedagogy";
import { canonicalSubjectKey } from "@aivo/scoring";
import { getTutorShell } from "@aivo/lesson-shell";
import { requireLearnerAccess } from "../lib/tenant.js";
import { CONCEPT_REGISTRY, conceptCatalogEntry, draftContentDecision, resolveEffectiveConceptBundle } from "../services/concepts/registry.js";
import { conceptTargetFrom } from "../services/adaptive-teaching-prepare.js";
import { entryCheckPolicyFor } from "../services/entry-check/policy.js";
import { emitLessonAudit } from "../lib/audit.js";
import { learningRouteLog } from "../lib/route-log.js";

function isLearnerCaller(request: unknown): boolean {
  return (request as { auth?: { role?: string } }).auth?.role === "LEARNER";
}

export function registerConceptRoutes(app: FastifyInstance, db: any) {
  app.post("/api/learning/learners/:learnerId/concepts/resolve", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const body = (request.body ?? {}) as { text?: unknown; tutorSlug?: unknown };
    if (typeof body.text !== "string") {
      return reply.code(400).send({ error: "text is required", code: "concept_request_invalid", reason: "empty" });
    }
    let tutorSubjectKey: string | null = null;
    let tutorSlug: string | null = null;
    if (body.tutorSlug != null) {
      if (typeof body.tutorSlug !== "string" || body.tutorSlug === "homework" || !getTutorShell(body.tutorSlug)) {
        return reply.code(404).send({ error: "Unknown tutor", code: "tutor_unknown" });
      }
      tutorSlug = body.tutorSlug;
      tutorSubjectKey = canonicalSubjectKey(getTutorShell(body.tutorSlug)!.subject);
    }

    const resolution = resolveConceptRequest({ text: body.text, tutorSubjectKey, registry: CONCEPT_REGISTRY });

    if (resolution.status === "invalid") {
      return reply.code(400).send({ error: "concept request text is empty or too long", code: "concept_request_invalid", reason: resolution.reason });
    }

    if (resolution.status === "ambiguous") {
      return reply.send({
        status: "ambiguous",
        registryVersion: resolution.registryVersion,
        question: resolution.question,
        options: resolution.options,
      });
    }

    if (resolution.status === "unresolved") {
      // A reviewable coverage task, de-duplicated per tenant + subject +
      // normalized text; the row carries no learner identity.
      let coverageRequest: { id: string; status: string; requestCount: number } | null = null;
      try {
        const [row] = await db
          .insert(conceptCoverageRequests)
          .values({
            tenantId: access.tenantId,
            subjectKey: resolution.coverageTask.tutorSubjectKey ?? "unscoped",
            normalizedText: resolution.coverageTask.normalizedText,
            reason: resolution.coverageTask.reason,
            registryVersion: resolution.coverageTask.registryVersion,
            intakeVersion: resolution.coverageTask.intakeVersion,
          })
          .onConflictDoUpdate({
            target: [conceptCoverageRequests.tenantId, conceptCoverageRequests.subjectKey, conceptCoverageRequests.normalizedText],
            targetWhere: sql`status = 'open'`,
            set: {
              requestCount: sql`${conceptCoverageRequests.requestCount} + 1`,
              lastRequestedAt: new Date(),
            },
          })
          .returning({ id: conceptCoverageRequests.id, status: conceptCoverageRequests.status, requestCount: conceptCoverageRequests.requestCount });
        coverageRequest = row ?? null;
      } catch (err) {
        learningRouteLog.logger.warn({ event: "concepts.coverage_request_failed", err }, "coverage request could not be recorded");
      }
      if (coverageRequest) {
        // Who caused the write is accountable data; the child's own words are
        // not repeated here (the coverage row holds only the normalized text).
        await emitLessonAudit({
          db,
          request,
          eventType: "CONCEPT_COVERAGE_REQUESTED",
          tenantId: access.tenantId,
          learnerId,
          resourceType: "concept_coverage_request",
          resourceId: coverageRequest.id,
          details: {
            coverageRequestId: coverageRequest.id,
            requestCount: coverageRequest.requestCount,
            reason: resolution.coverageTask.reason,
            subjectKey: resolution.coverageTask.tutorSubjectKey ?? "unscoped",
            tutorSlug,
            registryVersion: resolution.coverageTask.registryVersion,
          },
        });
      }
      return reply.send({
        status: "unresolved",
        registryVersion: resolution.registryVersion,
        reason: resolution.coverageTask.reason,
        coverageRequest,
        otherDomainOptions: resolution.otherDomainOptions,
        // Learner-safe: an honest "not yet", never a fabricated lesson.
        learnerMessage:
          resolution.coverageTask.reason === "outside_tutor_domain"
            ? "That sounds like a question for a different tutor."
            : "I don't have a lesson on that yet. I've asked for one to be made.",
      });
    }

    const entry = conceptCatalogEntry(resolution.concept.conceptId)!;
    const bundle = entry.bundle ? await resolveEffectiveConceptBundle(db, entry.bundle) : null;
    const draft = bundle ? draftContentDecision(bundle) : null;
    const subjectForGraph = getTutorShell(tutorSlug ?? bundle?.tutorSlug ?? "")?.subject ?? resolution.concept.subjectKey;
    const target = conceptTargetFrom(entry, subjectForGraph);
    const contentAvailable = bundle ? draft!.serve : target !== null;
    const policy = entryCheckPolicyFor(resolution.concept.subjectKey, resolution.concept.conceptId);
    const entryCheckServes = policy
      ? policy.contentReviewStatus === "reviewed" ||
        bundle?.reviewStatus === "reviewed" ||
        draftContentDecision({ reviewStatus: policy.contentReviewStatus }).serve
      : false;
    return reply.send({
      status: "resolved",
      registryVersion: resolution.registryVersion,
      matchedPhrase: resolution.matchedPhrase,
      concept: {
        conceptId: resolution.concept.conceptId,
        label: resolution.concept.label,
        subjectKey: resolution.concept.subjectKey,
        reviewStatus: bundle?.reviewStatus ?? resolution.concept.reviewStatus,
        hasReviewedContent: bundle?.reviewStatus === "reviewed",
        contentAvailable,
        contentUnavailableReason: contentAvailable ? null : bundle ? "content_pending_review" : "no_content_for_concept",
        // Illustrative references only — never a claim about the learner's school curriculum.
        objectiveRefs: resolution.concept.objectiveRefs,
      },
      entryCheck: policy
        ? { available: entryCheckServes, domain: policy.domain, conceptId: policy.conceptId, policyVersion: policy.version, bound: policy.bound }
        : { available: false, domain: resolution.concept.subjectKey, conceptId: resolution.concept.conceptId, policyVersion: null, bound: null },
      next: contentAvailable
        ? { action: "prepare_lesson", tutorSlug: tutorSlug ?? bundle?.tutorSlug ?? null, conceptId: resolution.concept.conceptId }
        : { action: "unavailable", reason: bundle ? "content_pending_review" : "no_content_for_concept" },
    });
  });

  app.get("/api/learning/learners/:learnerId/adaptive/frontiers", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    if (isLearnerCaller(request)) return reply.code(403).send({ error: "frontiers are an adult surface", code: "forbidden" });
    const rows = await db
      .select()
      .from(learnerPrerequisiteFrontiers)
      .where(and(eq(learnerPrerequisiteFrontiers.tenantId, access.tenantId), eq(learnerPrerequisiteFrontiers.learnerId, learnerId)))
      .orderBy(desc(learnerPrerequisiteFrontiers.updatedAt))
      .limit(50);
    return reply.send({
      frontiers: rows.map((r: any) => ({
        subjectKey: r.subjectKey,
        targetSkillId: r.targetSkillId,
        objectiveId: r.objectiveId,
        status: r.status,
        frontier: r.frontier,
        unresolvedReferences: r.unresolvedReferences,
        cyclesDetected: r.cyclesDetected,
        visited: r.visited,
        budget: { probesUsed: r.probesUsed, sessionsUsed: r.sessionsUsed },
        walkVersion: r.walkVersion,
        policyVersion: r.policyVersion,
        version: r.version,
        updatedAt: r.updatedAt,
      })),
    });
  });

  app.get("/api/learning/learners/:learnerId/adaptive/revisions", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    if (isLearnerCaller(request)) return reply.code(403).send({ error: "revisions are an adult surface", code: "forbidden" });
    const { sessionId } = (request.query ?? {}) as { sessionId?: string };
    const scope = and(
      eq(lessonShellPlanRevisions.tenantId, access.tenantId),
      eq(lessonShellPlanRevisions.learnerId, learnerId),
      ...(typeof sessionId === "string" && sessionId ? [eq(lessonShellPlanRevisions.sessionId, sessionId)] : []),
    );
    const rows = await db
      .select()
      .from(lessonShellPlanRevisions)
      .where(scope)
      .orderBy(desc(lessonShellPlanRevisions.createdAt))
      .limit(100);
    return reply.send({
      revisions: rows.map((r: any) => ({
        sessionId: r.sessionId,
        requestId: r.requestId,
        basePlanVersion: r.basePlanVersion,
        newPlanVersion: r.newPlanVersion,
        disposition: r.disposition,
        signal: r.signal,
        action: r.action,
        reason: r.reason,
        supportClass: r.supportClass,
        evidenceEffect: r.evidenceEffect,
        exposesAnswer: r.exposesAnswer,
        targetStepId: r.targetStepId,
        insertedStepIds: r.insertedStepIds,
        returnStepId: r.returnStepId,
        adultExplanation: (r.decision as { adultExplanation?: string } | null)?.adultExplanation ?? null,
        policyVersion: r.policyVersion,
        createdAt: r.createdAt,
      })),
    });
  });
}
