/**
 * task-support@v1 read routes (learning-svc).
 *
 *   GET /api/learning/task-support/capabilities
 *       ?subject=&gradeBand=&targetLanguage=&method=
 *     Factual capability per canonical subject × family: usable |
 *     practice_only | awaiting_reviewed_content | unavailable_language |
 *     unavailable_method | not_applicable, from the policy table and the
 *     item bank. Never a guess, never a silent substitute.
 *
 *   GET /api/learning/task-support/learners/:learnerId/evidence?limit=
 *     Authorized-adult view of per-attempt receipts: which component was
 *     observed, the demand actually evidenced, independence per dimension,
 *     the response method, uncertainty and the subject target — plus
 *     cross-domain SUPPORT offers whose basis is observation ids (never a
 *     mastery transfer, never a diagnosis). Relationship-checked; a learner
 *     token is refused (the learner flow uses verdicts, not receipts).
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { domainItemResponses, domainItems } from "@aivo/db";
import { SUBJECT_IDS } from "@aivo/aivo-intelligence-contracts";
import {
  COMPOSITION_METHODS,
  isTaskSupportSchema,
  recommendSupports,
  resolveTaskSupportCapability,
  SUBJECT_TASK_SUPPORT_POLICIES,
  TASK_FAMILIES,
  TASK_SUPPORT_CONTRACT_VERSION,
  TASK_SUPPORT_PAYLOAD_SCHEMAS,
  type CompositionMethod,
  type LanguageDemand,
  type TaskEvidenceReceipt,
} from "@aivo/lesson-shell";
import { extractAuth } from "../lib/tenant.js";
import { requireLearnerRelationshipAccess } from "../lib/learning-experience.js";
import { contentFactsFor, taskSupportBindingEnabledForTenant } from "../services/task-support/runtime.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
const GRADE_BANDS = new Set(["K-2", "3-5", "6-8", "9-12"]);

export function registerTaskSupportRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/learning/task-support/capabilities", {
    schema: { tags: ["TaskSupport"], operationId: "taskSupportCapabilities", querystring: LOOSE, response: { 200: LOOSE, 400: LOOSE, 401: LOOSE } },
  }, async (request, reply) => {
    const auth = await extractAuth(request);
    if (!auth) return reply.code(401).send({ error: "Authentication required" });
    const q = request.query as { subject?: string; gradeBand?: string; targetLanguage?: string; method?: string };
    if (q.subject && !(SUBJECT_IDS as readonly string[]).includes(q.subject)) {
      return reply.code(400).send({ error: "unknown_subject", allowed: SUBJECT_IDS });
    }
    if (q.gradeBand && !GRADE_BANDS.has(q.gradeBand)) return reply.code(400).send({ error: "unknown_grade_band", allowed: [...GRADE_BANDS] });
    if (q.method && !(COMPOSITION_METHODS as readonly string[]).includes(q.method)) {
      return reply.code(400).send({ error: "unknown_method", allowed: COMPOSITION_METHODS });
    }
    const bindingEnabled = await taskSupportBindingEnabledForTenant(db, auth.tenantId);
    const subjects = q.subject ? [q.subject] : [...SUBJECT_IDS];
    const rows = [];
    for (const subject of subjects) {
      const policy = SUBJECT_TASK_SUPPORT_POLICIES[subject as keyof typeof SUBJECT_TASK_SUPPORT_POLICIES];
      const families = [];
      for (const family of TASK_FAMILIES) {
        const method = (q.method as CompositionMethod | undefined) ?? null;
        const content = policy.explicitInstruction.includes(family)
          ? await contentFactsFor(db, { subject, family, gradeBand: q.gradeBand ?? null, targetLanguage: q.targetLanguage ?? null, method })
          : { approved: 0, inReview: 0, scoredApproved: 0, methods: [] as CompositionMethod[] };
        const resolution = resolveTaskSupportCapability({
          subject,
          family,
          targetLanguage: q.targetLanguage ?? null,
          method,
          content,
          bindingEnabled,
        });
        families.push({ family, ...resolution, content });
      }
      rows.push({
        subject,
        tutor: policy.tutor,
        adapter: policy.adapter,
        nativeApplication: policy.nativeApplication,
        taskUnderstanding: policy.taskUnderstanding,
        expression: policy.expression,
        grammarScoring: policy.grammarScoring,
        preserves: policy.preserves,
        neverGraded: policy.neverGraded,
        families,
      });
    }
    return { contractVersion: TASK_SUPPORT_CONTRACT_VERSION, bindingEnabled, gradeBand: q.gradeBand ?? null, targetLanguage: q.targetLanguage ?? null, subjects: rows };
  });

  app.get("/api/learning/task-support/learners/:learnerId/evidence", {
    schema: { tags: ["TaskSupport"], operationId: "taskSupportLearnerEvidence", params: LOOSE, querystring: LOOSE, response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE } },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const scope = await requireLearnerRelationshipAccess(db, request, reply, learnerId, [
      "guardian",
      "caregiver",
      "teacher",
      "therapist",
      "case_manager",
      "school_admin",
      "sped_lead",
      "district_admin",
      "platform_support",
    ]);
    if (!scope) return;
    const limit = Math.min(Math.max(Number((request.query as { limit?: string }).limit ?? 50) || 50, 1), 200);
    const rows = await db
      .select({
        responseId: domainItemResponses.id,
        sessionId: domainItemResponses.sessionId,
        stepId: domainItemResponses.stepId,
        result: domainItemResponses.result,
        response: domainItemResponses.response,
        evidence: domainItemResponses.evidence,
        createdAt: domainItemResponses.createdAt,
        itemKey: domainItems.itemKey,
        construct: domainItems.construct,
        schema: domainItems.schema,
        payload: domainItems.payload,
        itemStatus: domainItems.status,
      })
      .from(domainItemResponses)
      .innerJoin(domainItems, eq(domainItems.id, domainItemResponses.itemId))
      .where(and(eq(domainItemResponses.tenantId, scope.tenantId), eq(domainItemResponses.learnerId, learnerId)))
      .orderBy(desc(domainItemResponses.createdAt))
      .limit(limit);
    const receipts = [];
    const observations: Array<{ id: string; subject: string; demand: LanguageDemand; difficulty: boolean }> = [];
    for (const r of rows as Array<Record<string, any>>) {
      if (!isTaskSupportSchema(r.schema) || !r.evidence) continue;
      const evidence = r.evidence as TaskEvidenceReceipt;
      const payload = TASK_SUPPORT_PAYLOAD_SCHEMAS[r.schema as keyof typeof TASK_SUPPORT_PAYLOAD_SCHEMAS].safeParse(r.payload);
      const subjects = payload.success ? payload.data.subjects : [];
      const demands = payload.success ? payload.data.languageDemands : [];
      receipts.push({
        responseId: r.responseId,
        sessionId: r.sessionId,
        stepId: r.stepId,
        itemKey: r.itemKey,
        itemReviewStatus: r.itemStatus,
        construct: r.construct,
        subjects,
        recordedAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
        storedResult: r.result,
        response: r.response,
        evidence,
      });
      const struggled = evidence.dimensions.some((d) => d.role === "target" && d.status === "not_demonstrated");
      for (const demand of demands) observations.push({ id: r.responseId, subject: subjects[0] ?? "", demand, difficulty: struggled });
    }
    return {
      contractVersion: TASK_SUPPORT_CONTRACT_VERSION,
      learnerId,
      relationship: scope.relationship,
      receipts,
      // Offers of the same anchoring support where other subjects' tasks
      // carry the same relation language. Recommendations, never mastery.
      supportRecommendations: recommendSupports({ observations }),
    };
  });
}
