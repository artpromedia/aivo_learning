/**
 * Adaptive-learning read APIs (Correction Initiative §16/§17) — the
 * learner-scoped surfaces the adult dashboards read:
 *
 *   GET /api/learning/learners/:learnerId/adaptation-explainability
 *       recent adaptive_explainability_events, newest first, with all three
 *       audience-facing summaries (limit clamped 1..100);
 *   GET /api/learning/learners/:learnerId/progress-to-grade-level
 *       per-subject progress toward the enrolled grade: alignment bands
 *       (learners.curriculum_alignment) + honest mastery-evidence aggregates
 *       (distinct skills by their LATEST outcome — a skill that moved from
 *       emerging to mastered counts once, in its current bucket) + the latest
 *       target standard seen in adaptive_lesson_plans;
 *   GET /api/learning/learners/:learnerId/access-plan
 *       the CURRENT access plan resolved live through the same deterministic
 *       planner the lesson path uses (planAdaptiveLesson) — never a stale
 *       snapshot; 422 when the grade context is unresolvable.
 *
 * Every route is learner-scoped via requireLearnerAccess.
 */
import { FastifyInstance } from "fastify";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  adaptiveExplainabilityEvents,
  adaptiveLessonPlans,
  adaptiveMasteryEvidence,
  adaptiveNextActionDecisions,
  brainStates,
  learners,
  learnerProfiles,
  lessonSessions,
} from "@aivo/db";
import { getTutorShell } from "@aivo/lesson-shell";
import {
  TUTOR_KEY_TO_SKU,
  ALL_TUTOR_KEYS,
  type TutorKey,
} from "@aivo/billing-entitlements";
import {
  canonicalSubjectKey,
  gradeBandIndex,
  normalizeGradeBand,
  type GradeBand,
} from "@aivo/scoring";
import { requireLearnerAccess } from "../lib/tenant.js";
import { buildAdaptationExplanation } from "../services/adaptation-explanation.js";
import { planAdaptiveLesson } from "../services/adaptive-lesson-planner.js";
import type { ScaffoldLevels } from "../services/scaffold-fading.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

const OUTCOME_KEYS = {
  mastered_independent: "masteredIndependent",
  mastered_with_support: "masteredWithSupport",
  emerging: "emerging",
  prerequisite_gap: "prerequisiteGap",
  access_barrier: "accessBarrier",
  not_assessed: "notAssessed",
} as const;

type OutcomeCounts = Record<(typeof OUTCOME_KEYS)[keyof typeof OUTCOME_KEYS], number>;

function emptyCounts(): OutcomeCounts {
  return {
    masteredIndependent: 0,
    masteredWithSupport: 0,
    emerging: 0,
    prerequisiteGap: 0,
    accessBarrier: 0,
    notAssessed: 0,
  };
}

function isTutorKey(value: string): value is TutorKey {
  return (ALL_TUTOR_KEYS as readonly string[]).includes(value);
}

function toIso(v: unknown): string | null {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string") return v;
  return null;
}

/** Clamp a query limit into [1, 100]; non-numeric input falls back to `dflt`. */
function clampLimit(raw: unknown, dflt: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(100, Math.max(1, Math.trunc(n)));
}

export function registerAdaptiveRoutes(app: FastifyInstance, db: any): void {
  // ---- Explainability feed (spec §17: every decision answerable) ----------
  app.get("/api/learning/learners/:learnerId/adaptation-explainability", {
    schema: {
      tags: ["Adaptive"],
      operationId: "listAdaptationExplainability",
      summary: "Recent adaptation decisions with audience-facing explanations, newest first",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const limit = clampLimit((request.query as { limit?: string }).limit, 20);

    const rows = await db
      .select({
        id: adaptiveExplainabilityEvents.id,
        decision: adaptiveExplainabilityEvents.decision,
        parentFacingSummary: adaptiveExplainabilityEvents.parentFacingSummary,
        teacherFacingSummary: adaptiveExplainabilityEvents.teacherFacingSummary,
        learnerFacingSummary: adaptiveExplainabilityEvents.learnerFacingSummary,
        confidence: adaptiveExplainabilityEvents.confidence,
        createdAt: adaptiveExplainabilityEvents.createdAt,
        lessonSessionId: adaptiveExplainabilityEvents.lessonSessionId,
      })
      .from(adaptiveExplainabilityEvents)
      .where(and(
        eq(adaptiveExplainabilityEvents.learnerId, learnerId),
        eq(adaptiveExplainabilityEvents.tenantId, access.tenantId),
      ))
      .orderBy(desc(adaptiveExplainabilityEvents.createdAt))
      .limit(limit);

    return {
      learnerId,
      events: rows.map((r: any) => ({ ...r, createdAt: toIso(r.createdAt) })),
    };
  });

  // ---- Contract-shaped explanation for one session's decision -------------
  // Serves the shared AdaptationExplanation record (contracts V1.3): the
  // closed 12-code reason library, learner-safe + adult copy, pins to the
  // persisted profile/curriculum/model revisions, evidence freshness, and
  // text-label confidence. 404 when no decision row exists — an honest
  // absence, never a fabricated explanation.
  app.get("/api/learning/learners/:learnerId/sessions/:sessionId/adaptation-explanation", {
    schema: {
      tags: ["Adaptive"],
      operationId: "getAdaptationExplanation",
      summary: "Why this lesson: the session's persisted decision mapped to the shared explanation contract",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, sessionId } = request.params as { learnerId: string; sessionId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;

    const [decision] = await db
      .select()
      .from(adaptiveNextActionDecisions)
      .where(and(
        eq(adaptiveNextActionDecisions.learnerId, learnerId),
        eq(adaptiveNextActionDecisions.tenantId, access.tenantId),
        eq(adaptiveNextActionDecisions.lessonSessionId, sessionId),
      ))
      .orderBy(desc(adaptiveNextActionDecisions.decidedAt))
      .limit(1);

    if (!decision) {
      return reply.code(404).send({
        error: "no_decision_recorded",
        message: "No adaptation decision is recorded for this session, so there is no explanation to show.",
      });
    }

    const events = await db
      .select()
      .from(adaptiveExplainabilityEvents)
      .where(and(
        eq(adaptiveExplainabilityEvents.learnerId, learnerId),
        eq(adaptiveExplainabilityEvents.tenantId, access.tenantId),
        eq(adaptiveExplainabilityEvents.lessonSessionId, sessionId),
      ))
      .orderBy(asc(adaptiveExplainabilityEvents.createdAt));

    const [plan] = await db
      .select({
        targetStandard: adaptiveLessonPlans.targetStandard,
        adaptationsApplied: adaptiveLessonPlans.adaptationsApplied,
        readingDemand: adaptiveLessonPlans.readingDemand,
        actualReadability: adaptiveLessonPlans.actualReadability,
        readabilityBand: adaptiveLessonPlans.readabilityBand,
        contentSource: adaptiveLessonPlans.contentSource,
        contentVersion: adaptiveLessonPlans.contentVersion,
        contentLocale: adaptiveLessonPlans.contentLocale,
        profileRevisionId: adaptiveLessonPlans.profileRevisionId,
      })
      .from(adaptiveLessonPlans)
      .where(and(
        eq(adaptiveLessonPlans.learnerId, learnerId),
        eq(adaptiveLessonPlans.tenantId, access.tenantId),
        eq(adaptiveLessonPlans.lessonSessionId, sessionId),
      ))
      .limit(1);

    const explanation = buildAdaptationExplanation({
      decision: decision as any,
      events: events as any[],
      plan: (plan as any) ?? null,
    });
    if (!explanation) {
      return reply.code(404).send({ error: "no_decision_recorded" });
    }
    return {
      explanation,
      // Additive content provenance (migration 0232): the plan row's reading
      // demand and MEASURED serve facts. Null = honestly unknown (legacy
      // plans / failed measurement), never fabricated.
      contentProvenance: plan
        ? {
            readingDemand: plan.readingDemand ?? null,
            servedReadability: plan.actualReadability ?? null,
            readabilityBand: plan.readabilityBand ?? null,
            contentSource: plan.contentSource ?? null,
            contentVersion: plan.contentVersion ?? null,
            contentLocale: plan.contentLocale ?? null,
            profileRevisionId: plan.profileRevisionId ?? null,
          }
        : null,
    };
  });

  // ---- Progress to grade level (per subject) -------------------------------
  app.get("/api/learning/learners/:learnerId/progress-to-grade-level", {
    schema: {
      tags: ["Adaptive"],
      operationId: "getProgressToGradeLevel",
      summary: "Per-subject progress toward the enrolled grade: bands, mastery-evidence aggregates, latest target standard",
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const { subject } = request.query as { subject?: string };
    let wantedKey: string | null = null;
    if (subject != null && subject !== "") {
      wantedKey = canonicalSubjectKey(subject);
      if (!wantedKey) return reply.code(400).send({ error: "unknown_subject", subject });
    }

    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, learnerId));
    if (!learnerRow) return reply.code(404).send({ error: "Learner not found" });

    const alignment = (learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>;
    const gradeBand =
      normalizeGradeBand(typeof alignment.grade_band === "string" ? alignment.grade_band : null) ??
      normalizeGradeBand(learnerRow.gradeLevel);
    const globalDelivery = normalizeGradeBand(
      typeof alignment.delivery_level === "string" ? alignment.delivery_level : null,
    );
    const deliveryBySubject: Record<string, GradeBand> = {};
    if (alignment.delivery_levels && typeof alignment.delivery_levels === "object") {
      for (const [k, v] of Object.entries(alignment.delivery_levels as Record<string, unknown>)) {
        const key = canonicalSubjectKey(k) ?? k;
        const band = typeof v === "string" ? normalizeGradeBand(v) : null;
        if (band) deliveryBySubject[key] = band;
      }
    }

    // Evidence, oldest → newest so the LAST write per (subject, skill) wins:
    // the aggregate reflects each skill's current honest status, never a
    // double count of its history.
    const evidence = await db
      .select({
        subjectKey: adaptiveMasteryEvidence.subjectKey,
        skillId: adaptiveMasteryEvidence.skillId,
        outcome: adaptiveMasteryEvidence.outcome,
        createdAt: adaptiveMasteryEvidence.createdAt,
      })
      .from(adaptiveMasteryEvidence)
      .where(and(
        eq(adaptiveMasteryEvidence.learnerId, learnerId),
        eq(adaptiveMasteryEvidence.tenantId, access.tenantId),
      ))
      .orderBy(asc(adaptiveMasteryEvidence.createdAt), asc(adaptiveMasteryEvidence.id));
    const latestOutcomeBySubject = new Map<string, Map<string, string>>();
    const lastEvidenceAt = new Map<string, string | null>();
    for (const row of evidence as Array<{ subjectKey: string; skillId: string; outcome: string; createdAt: unknown }>) {
      const key = canonicalSubjectKey(row.subjectKey) ?? row.subjectKey;
      let skills = latestOutcomeBySubject.get(key);
      if (!skills) {
        skills = new Map();
        latestOutcomeBySubject.set(key, skills);
      }
      skills.set(row.skillId, row.outcome);
      lastEvidenceAt.set(key, toIso(row.createdAt));
    }

    // Latest curriculum target per subject (the never-lowered anchor).
    const planRows = await db
      .select({
        subjectId: adaptiveLessonPlans.subjectId,
        targetStandard: adaptiveLessonPlans.targetStandard,
      })
      .from(adaptiveLessonPlans)
      .where(and(
        eq(adaptiveLessonPlans.learnerId, learnerId),
        eq(adaptiveLessonPlans.tenantId, access.tenantId),
      ))
      .orderBy(desc(adaptiveLessonPlans.createdAt))
      .limit(200);
    const latestTargetBySubject = new Map<string, unknown>();
    for (const row of planRows as Array<{ subjectId: string; targetStandard: unknown }>) {
      const key = canonicalSubjectKey(row.subjectId) ?? row.subjectId;
      if (!latestTargetBySubject.has(key)) latestTargetBySubject.set(key, row.targetStandard);
    }

    // Subjects present in the data: evidence ∪ plans ∪ per-subject placement
    // (a placed-but-not-yet-practiced subject still answers with its bands).
    const subjectKeys = new Set<string>([
      ...latestOutcomeBySubject.keys(),
      ...latestTargetBySubject.keys(),
      ...Object.keys(deliveryBySubject),
    ]);
    if (wantedKey) {
      subjectKeys.clear();
      subjectKeys.add(wantedKey);
    }

    const subjects: Record<string, unknown> = {};
    for (const key of [...subjectKeys].sort()) {
      const counts = emptyCounts();
      const skills = latestOutcomeBySubject.get(key);
      if (skills) {
        for (const outcome of skills.values()) {
          const bucket = OUTCOME_KEYS[outcome as keyof typeof OUTCOME_KEYS];
          if (bucket) counts[bucket] += 1;
        }
      }
      const deliveryLevel = deliveryBySubject[key] ?? globalDelivery ?? gradeBand ?? null;
      subjects[key] = {
        subjectKey: key,
        gradeBand: gradeBand ?? null,
        deliveryLevel,
        gapBands:
          gradeBand && deliveryLevel ? gradeBandIndex(gradeBand) - gradeBandIndex(deliveryLevel) : null,
        counts,
        distinctSkills: skills?.size ?? 0,
        latestTargetStandard: latestTargetBySubject.get(key) ?? null,
        lastEvidenceAt: lastEvidenceAt.get(key) ?? null,
      };
    }

    return { learnerId, gradeBand: gradeBand ?? null, subjects };
  });

  // ---- Current access plan (resolved live through the planner) -------------
  app.get("/api/learning/learners/:learnerId/access-plan", {
    schema: {
      tags: ["Adaptive"],
      operationId: "getCurrentAccessPlan",
      summary: "Resolve the learner's CURRENT access plan for a tutor via the adaptive planner",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 422: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const tutorSlug = (request.query as { tutor?: string }).tutor ?? "nova";
    if (!isTutorKey(tutorSlug)) {
      return reply.code(404).send({ error: "Unknown tutor", tutorSlug });
    }
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const shell = getTutorShell(tutorSlug)!;
    const tutorSku = TUTOR_KEY_TO_SKU[tutorSlug];

    // Planner-input assembly — intentionally the same ~30 lines lesson-shell
    // prepare runs (learner row → brain row → baseline profile → durable
    // mastered/recent evidence). Duplicated rather than factored out of
    // lesson-shell.ts so the lesson path stays untouched; if the assembly
    // changes there, mirror it here.
    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, learnerId));
    if (!learnerRow) return reply.code(404).send({ error: "Learner not found" });

    const [brainRow] = await db
      .select({
        curriculumAlignment: brainStates.curriculumAlignment,
        functioningLevelProfile: brainStates.functioningLevelProfile,
        activeAccommodations: brainStates.activeAccommodations,
        scaffoldLevels: brainStates.scaffoldLevels,
      })
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId))
      .orderBy(desc(brainStates.version))
      .limit(1);

    const [profileRow] = await db
      .select({
        modalityFit: learnerProfiles.modalityFit,
        frustrationTolerance: learnerProfiles.frustrationTolerance,
      })
      .from(learnerProfiles)
      .where(eq(learnerProfiles.learnerId, learnerId));

    const recent = await db
      .select({ sessionData: lessonSessions.sessionData, masteryAfter: lessonSessions.masteryAfter })
      .from(lessonSessions)
      .where(and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.tutorSku, tutorSku),
        eq(lessonSessions.status, "COMPLETED"),
      ))
      .orderBy(desc(lessonSessions.completedAt))
      .limit(50);
    const masteredSkillIds = new Set<string>();
    for (const r of recent as Array<{ masteryAfter: unknown }>) {
      for (const [skill, score] of Object.entries((r.masteryAfter ?? {}) as Record<string, number>)) {
        if (typeof score === "number" && score >= 70) masteredSkillIds.add(skill);
      }
    }
    const recentSkillIds = new Set(
      (recent as Array<{ sessionData: unknown }>)
        .slice(0, 3)
        .map((r) => ((r.sessionData as Record<string, any> | null)?.lessonShell?.lesson?.skillCode))
        .filter((s: unknown): s is string => typeof s === "string"),
    );

    const alignment = (brainRow?.curriculumAlignment ?? learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>;
    const plan = planAdaptiveLesson({
      learnerId,
      tenantId: access.tenantId,
      tutorSlug,
      subject: shell.subject,
      alignment,
      learnerGradeLevel: learnerRow.gradeLevel ?? null,
      functioningLevel:
        ((brainRow?.functioningLevelProfile as { level?: string } | null)?.level as string) ?? "STANDARD",
      activeAccommodations: (brainRow?.activeAccommodations as string[]) ?? [],
      scaffoldLevels: (brainRow?.scaffoldLevels ?? null) as ScaffoldLevels | null,
      baseline: profileRow
        ? {
            modalityOrder: Array.isArray(profileRow.modalityFit)
              ? (profileRow.modalityFit as Array<{ modality?: string }>)
                  .map((m) => m?.modality)
                  .filter((m): m is string => typeof m === "string")
              : undefined,
            frustrationTolerance:
              (profileRow.frustrationTolerance as "low" | "moderate" | "high" | null) ?? undefined,
          }
        : null,
      masteredSkillIds,
      recentSkillIds,
    });
    if (!plan) {
      return reply.code(422).send({ error: "grade_unresolvable" });
    }

    // Additive (migration 0232): beside the LIVE resolution, the newest
    // persisted plan row's measured serve facts for this learner + tutor —
    // reading demand as served, measured readability, content source and the
    // exact profile revision pinned as planning input. Null fields (or a
    // null block) = honestly unknown, never fabricated.
    const [lastPlanRow] = await db
      .select({
        lessonSessionId: adaptiveLessonPlans.lessonSessionId,
        readingDemand: adaptiveLessonPlans.readingDemand,
        actualReadability: adaptiveLessonPlans.actualReadability,
        readabilityBand: adaptiveLessonPlans.readabilityBand,
        contentSource: adaptiveLessonPlans.contentSource,
        contentVersion: adaptiveLessonPlans.contentVersion,
        contentLocale: adaptiveLessonPlans.contentLocale,
        profileRevisionId: adaptiveLessonPlans.profileRevisionId,
        createdAt: adaptiveLessonPlans.createdAt,
      })
      .from(adaptiveLessonPlans)
      .where(and(
        eq(adaptiveLessonPlans.learnerId, learnerId),
        eq(adaptiveLessonPlans.tenantId, access.tenantId),
        eq(adaptiveLessonPlans.tutorKey, tutorSlug),
      ))
      .orderBy(desc(adaptiveLessonPlans.createdAt))
      .limit(1);

    return {
      learnerId,
      tutorSlug,
      subject: shell.subject,
      targets: plan.targets,
      accessPlan: plan.accessPlan,
      scaffoldRung: plan.scaffoldRung,
      prerequisiteBridge: plan.prerequisiteBridge,
      curriculumTarget: plan.curriculumTarget,
      lastServed: lastPlanRow
        ? {
            lessonSessionId: lastPlanRow.lessonSessionId,
            readingDemand: lastPlanRow.readingDemand ?? null,
            servedReadability: lastPlanRow.actualReadability ?? null,
            readabilityBand: lastPlanRow.readabilityBand ?? null,
            contentSource: lastPlanRow.contentSource ?? null,
            contentVersion: lastPlanRow.contentVersion ?? null,
            contentLocale: lastPlanRow.contentLocale ?? null,
            profileRevisionId: lastPlanRow.profileRevisionId ?? null,
            servedAt: toIso(lastPlanRow.createdAt),
          }
        : null,
    };
  });

  // BD-02 (Main Brain design handoff): per-skill mastery-evidence read —
  // the SkillEvidenceTable / EvidenceDrawer wire. Rows come straight from
  // adaptive_mastery_evidence (immutable; standardCode null = bridge skill
  // that never credits the standard; supportLevel = scaffold rung in force;
  // hintsUsed/inputMode/latency are captured values — null stays null).
  app.get("/api/learning/learners/:learnerId/mastery-evidence", {
    schema: { response: { 200: LOOSE } },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const { subject, skill, limit } = request.query as {
      subject?: string;
      skill?: string;
      limit?: string;
    };
    const max = Math.min(200, Math.max(1, Number(limit ?? 50) || 50));
    const conditions = [eq(adaptiveMasteryEvidence.learnerId, learnerId)];
    if (subject) {
      conditions.push(
        eq(adaptiveMasteryEvidence.subjectKey, canonicalSubjectKey(subject) ?? subject),
      );
    }
    if (skill) conditions.push(eq(adaptiveMasteryEvidence.skillId, skill));
    const rows = await db
      .select()
      .from(adaptiveMasteryEvidence)
      .where(and(...conditions))
      .orderBy(desc(adaptiveMasteryEvidence.createdAt))
      .limit(max);
    return {
      learnerId,
      evidence: rows.map((r: typeof adaptiveMasteryEvidence.$inferSelect) => ({
        id: r.id,
        subjectKey: r.subjectKey,
        skillId: r.skillId,
        standardCode: r.standardCode,
        isBridgeSkill: r.standardCode === null,
        targetGrade: r.targetGrade,
        supportLevel: r.supportLevel,
        inputMode: r.inputMode,
        attempted: r.attempted,
        correct: r.correct,
        hintsUsed: r.hintsUsed,
        promptLevel: r.promptLevel,
        responseLatencyMs: r.responseLatencyMs,
        outcome: r.outcome,
        confidence: r.confidence,
        profileVersion: r.profileVersion,
        observedStateVersion: r.observedStateVersion,
        sourceSurface: r.sourceSurface,
        createdAt: r.createdAt?.toISOString?.() ?? null,
      })),
    };
  });
}
