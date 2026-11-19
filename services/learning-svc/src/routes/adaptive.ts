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
import { and, asc, desc, eq, getTableColumns, gte, inArray, sql } from "drizzle-orm";
import {
  adaptiveExplainabilityEvents,
  adaptiveLessonPlans,
  adaptiveMasteryEvidence,
  adaptiveNextActionDecisions,
  brainStates,
  entryCheckEvidence,
  entryCheckSessions,
  learnerAdaptiveProfiles,
  learners,
  learnerProfiles,
  lessonSessions,
  therapistAssessments,
  teacherObjectivePins,
  measurementScaleArtifacts,
} from "@aivo/db";
import { entryCheckPolicyFor } from "../services/entry-check/policy.js";
import { applyRequiredSupportFloor, resolveSubjectInstructionalContext, type LessonConformanceResult, type LessonInstructionContract } from "@aivo/pedagogy";
import { extractAuth } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";
import {
  buildDomainDetail,
  buildDomainSummary,
  buildSessionAdaptiveSummary,
  skillTiles,
  summarizeConformance,
  type AcademicContextLike,
  type DomainInputs,
  type ExplanationRowLike,
  type LatestPlanLike,
  type MasteryEvidenceRowLike,
  type SessionRowLike,
} from "../services/adaptive-domain-view.js";
import { deriveSkillEvidenceState } from "../services/skill-evidence-state.js";
import { getSkillCatalogue } from "../services/skill-catalogue.js";
import { learnerSkillState } from "../services/learner-skill-progress.js";
import { TUTOR_SUBJECTS } from "@aivo/aivo-intelligence-contracts";
import {
  decodeEvidenceCursor,
  encodeCursor,
  hasFilters,
  needsCatalogue,
  pageTiles,
  parseSkillListQuery,
} from "../services/skill-list-query.js";
import {
  CURSOR_AT,
  EVIDENCE_ORDER,
  evidenceAfterCursor,
  evidenceFilterConditions,
} from "../services/mastery-evidence-page.js";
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
import { requireLearnerAccess, requireLearnerAccessTyped } from "../lib/tenant.js";
import { buildAdaptationExplanation, learnerAdaptationExplanation } from "../services/adaptation-explanation.js";
import { representationExplanationFor } from "./lesson-representations.js";
import { planAdaptiveLesson } from "../services/adaptive-lesson-planner.js";
import { lookupGoverningProfile } from "../services/governing-profile-lookup.js";
import { governedPlanningInputs, readLearnerAccessibilityPrefs } from "../services/governed-planning-inputs.js";
import { graphsForSubject } from "../services/skill-sequencer.js";
import type { ScaffoldLevels } from "../services/scaffold-fading.js";
import { learningRouteLog } from "../lib/route-log.js";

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
    // IX03: the child's OWN read (the lesson's "Why this lesson?" panel and
    // chip) gets the learner register only. The adult copy and evidence refs
    // name the delivery level, enrolled grade and break preview band, and the
    // plan's reading demand and readability ARE the child's level, so only
    // the content's source, version and locale travel. Adults keep the record.
    if (access.relationship === "self") {
      return {
        explanation: learnerAdaptationExplanation(explanation),
        contentProvenance: plan
          ? {
              contentSource: plan.contentSource ?? null,
              contentVersion: plan.contentVersion ?? null,
              contentLocale: plan.contentLocale ?? null,
            }
          : null,
      };
    }
    // P4 (D01): additive, ADULT-read-only representation history
    // (representation-explanation.v1). Absent when the session recorded no
    // representation requests — never invented, never on the learner's own
    // read (the self branch returned above).
    const representations = await representationExplanationFor(db, {
      sessionId,
      profileStatus: "current",
      profileAsOf: explanation.freshness ?? null,
    }).catch(() => null);
    return {
      explanation,
      ...(representations ? { representations } : {}),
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
      const gapBands =
        gradeBand && deliveryLevel ? gradeBandIndex(gradeBand) - gradeBandIndex(deliveryLevel) : null;
      // BX01: the walk window [delivery level .. enrolled grade] measured in
      // GRAPH skills — the same ids the sequencer walks and completions now
      // record evidence under. skillsToGrade counts the window's skills
      // without independent mastery evidence; caughtUp = the delivery level
      // has reached the enrolled grade band.
      let skillsToGrade: number | null = null;
      if (gradeBand) {
        const gradeIdx = gradeBandIndex(gradeBand);
        const floorIdx = deliveryLevel ? Math.min(gradeBandIndex(deliveryLevel), gradeIdx) : gradeIdx;
        const masteredIndependent = new Set<string>();
        if (skills) {
          for (const [skillId, outcome] of skills) {
            if (outcome === "mastered_independent") masteredIndependent.add(skillId);
          }
        }
        skillsToGrade = graphsForSubject(key)
          .flatMap((g) => g.skills)
          .filter((s) => {
            const band = normalizeGradeBand(s.gradeBand === "PRE_K" ? "K" : s.gradeBand);
            if (!band) return false;
            const idx = gradeBandIndex(band);
            return idx >= floorIdx && idx <= gradeIdx && !masteredIndependent.has(s.id);
          }).length;
      }
      subjects[key] = {
        subjectKey: key,
        gradeBand: gradeBand ?? null,
        deliveryLevel,
        gapBands,
        caughtUp: gapBands !== null && gapBands <= 0,
        skillsToGrade,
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
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE, 503: LOOSE },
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
    // changes there, mirror it here. The governing profile's inputs are NOT
    // mirrored: both routes take them from services/governed-planning-inputs.ts (D-C).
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

    // D-C: the governing profile shapes the plan exactly as it does in
    // lesson prepare — same typed lookup, same derivation of the planner's
    // profile inputs (accessProfile, cognitiveProfile, brain + required
    // accommodations) and of the required-support floor
    // (services/governed-planning-inputs.ts). The preview used to resolve
    // from brain accommodations alone, so it could show a plan no lesson was
    // served under. Fail closed like prepare: an unreadable profile is a
    // typed retryable 503 (never a plan missing its required
    // accommodations), withdrawn authority a typed 409 (no new adaptive
    // processing) — neither resolves a plan.
    const profileLookup = await lookupGoverningProfile(db, { tenantId: access.tenantId, learnerId });
    if (profileLookup.status === "temporarily_unavailable") {
      learningRouteLog.logger.warn(
        { event: "access_plan.profile_temporarily_unavailable", learnerId, tutorSlug, err: profileLookup.error },
        "governing profile read failed after retry; access plan not resolved",
      );
      return reply.code(503).send({
        error: "profile_temporarily_unavailable",
        code: "profile_temporarily_unavailable",
        retryable: true,
      });
    }
    if (profileLookup.status === "authority_withdrawn") {
      return reply.code(409).send({
        error: "profile_authority_withdrawn",
        code: "profile_authority_withdrawn",
        reason: profileLookup.reason,
      });
    }
    const brainAccommodations = Array.isArray(brainRow?.activeAccommodations)
      ? (brainRow.activeAccommodations as unknown[]).filter((a): a is string => typeof a === "string")
      : [];
    const governed = governedPlanningInputs({
      lookup: profileLookup,
      tutorSlug,
      brainAccommodations,
      prefs: await readLearnerAccessibilityPrefs(db, learnerId, learningRouteLog.logger),
    });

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
      scaffoldLevels: (brainRow?.scaffoldLevels ?? null) as ScaffoldLevels | null,
      // activeAccommodations (brain + required), accessProfile,
      // cognitiveProfile, profileRevision — the same inputs prepare passes.
      ...governed.plannerInputs,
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
      // P06 (as in prepare): required supports floor the access plan.
      accessPlan: applyRequiredSupportFloor(plan.accessPlan, governed.earlySupports),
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
  //
  // C1 (mobile BrainInsights), additive: `evidence` is ALWAYS an array, and
  // the response says why it is empty — `state: "empty"` with `reason`
  // `no_evidence_recorded` (nothing measured for this learner yet) or
  // `no_match_for_filter` (evidence exists, none matches the filters) —
  // plus `readAt` and `sourceAsOf` (newest row's createdAt, null when none).
  // A failed read is 503 `temporarily_unavailable`, never `evidence: []`;
  // denials are typed (`learner_not_found`).
  //
  // BK-F2, additive (docs/adaptive-learning/bk-f2-readable-skills-design.md):
  // every row carries the catalogue's label / subject / subDomain /
  // gradeBand / frameworkRefs (null when the skill is not in the catalogue);
  // keyset `cursor` paging (`nextCursor`, `matched`); filters `subject`,
  // `subDomain`, `grade`, `state` and search `q`. No new parameter → the
  // newest 50 rows, as before.
  app.get("/api/learning/learners/:learnerId/mastery-evidence", {
    schema: { response: { 200: LOOSE, 401: LOOSE, 404: LOOSE, 422: LOOSE, 503: LOOSE } },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccessTyped(request, reply, db, learnerId);
    if (!access) return;
    reply.header("cache-control", "private, no-store");
    const parsed = parseSkillListQuery((request.query ?? {}) as Record<string, unknown>);
    if (!parsed.ok) {
      return reply.code(422).send({ error: "validation", code: parsed.code, ...(parsed.allowed ? { allowed: parsed.allowed } : {}) });
    }
    const query = parsed.value;
    const cursor = query.cursor ? decodeEvidenceCursor(query.cursor) : null;
    if (query.cursor && !cursor) return reply.code(422).send({ error: "validation", code: "invalid_cursor" });
    const catalogue = getSkillCatalogue();
    if (catalogue.state === "unavailable" && needsCatalogue(query.filters)) {
      return reply.code(503).send({ error: "skill_catalogue_unavailable", code: "skill_catalogue_unavailable", retryable: false });
    }
    const filterConditions = [eq(adaptiveMasteryEvidence.learnerId, learnerId), ...evidenceFilterConditions(query, catalogue)];
    const pageConditions = cursor ? [...filterConditions, evidenceAfterCursor(cursor)] : filterConditions;
    const filtered = hasFilters(query.filters) || Boolean(cursor);
    let rows: Array<typeof adaptiveMasteryEvidence.$inferSelect & { cursorAt: string }>;
    let matched = 0;
    let anyForLearner = true;
    try {
      const [pageRows, countRows] = await Promise.all([
        db
          .select({ ...getTableColumns(adaptiveMasteryEvidence), cursorAt: CURSOR_AT })
          .from(adaptiveMasteryEvidence)
          .where(and(...pageConditions))
          .orderBy(...EVIDENCE_ORDER)
          .limit(query.limit + 1),
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(adaptiveMasteryEvidence)
          .where(and(...filterConditions)),
      ]);
      rows = pageRows;
      matched = Number(countRows[0]?.n ?? 0);
      if (rows.length === 0 && filtered) {
        const [probe] = await db
          .select({ id: adaptiveMasteryEvidence.id })
          .from(adaptiveMasteryEvidence)
          .where(eq(adaptiveMasteryEvidence.learnerId, learnerId))
          .limit(1);
        anyForLearner = Boolean(probe);
      } else if (rows.length === 0) {
        anyForLearner = false;
      }
    } catch (err) {
      learningRouteLog.logger.warn({ err, learnerId }, "mastery evidence read failed");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    const nextCursor = rows.length > query.limit && last ? encodeCursor({ t: last.cursorAt, id: last.id }) : null;
    const newest = page[0]?.createdAt ?? null;
    return {
      contract: "mastery-evidence.v2",
      state: page.length > 0 ? "ok" : "empty",
      reason: page.length > 0 ? null : anyForLearner ? "no_match_for_filter" : "no_evidence_recorded",
      readAt: new Date().toISOString(),
      sourceAsOf: newest ? new Date(newest).toISOString() : null,
      learnerId,
      evidence: page.map((r) => ({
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
        ...catalogue.fieldsFor(r.skillId),
      })),
      limit: query.limit,
      nextCursor,
      matched,
      filters: query.filters,
      skillCatalogue: catalogue.state,
    };
  });

  // =========================================================================
  // Workstream 8 — adult read models (D per-domain view, F session summary,
  // Admin 2 conformance). Every value is read from stored truth: the latest
  // plan's instruction contract, immutable mastery-evidence rows, the
  // canonical per-skill evidence state and the approved revision's academic
  // context. Nothing is inferred across domains; absence renders as absence.
  // =========================================================================

  const {
    WS8_SESSION_LIMIT,
    loadApprovedRevision,
    loadDomainInputs,
    learnerGradeLevelOf,
    sessionRow,
    masteryRow,
    planRow,
    explanationRow,
  } = createDomainInputLoaders(db);

  // ---- D: every tutor domain, each labelled by what its evidence IS ------
  app.get("/api/learning/learners/:learnerId/adaptive/domains", {
    schema: {
      tags: ["Adaptive"],
      operationId: "listAdaptiveDomains",
      summary: "Per-tutor domain list with evidence class, freshness and the latest contract's target status",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const now = new Date();
    const [revision, gradeLevel] = await Promise.all([
      loadApprovedRevision(learnerId, access.tenantId),
      learnerGradeLevelOf(learnerId),
    ]);
    const domains = [];
    for (const key of ALL_TUTOR_KEYS) {
      const inputs = await loadDomainInputs(access, learnerId, key, now, { revision, learnerGradeLevel: gradeLevel });
      domains.push(buildDomainSummary(inputs));
    }
    return {
      learnerId,
      profile: revision ? { revisionId: revision.id, profileVersion: revision.profileVersion, reviewStatus: "approved" } : null,
      domains,
      invariants: {
        noGlobalLevel: true,
        noMentalAge: true,
        noMasteryPercent: true,
        exactGradeEquivalent: "shown_with_validated_pinned_artifact | scale_expired | no_validated_scale_pinned",
      },
    };
  });

  // ---- D: one domain in full ---------------------------------------------
  app.get("/api/learning/learners/:learnerId/adaptive/domains/:tutorSlug", {
    schema: {
      tags: ["Adaptive"],
      operationId: "getAdaptiveDomain",
      summary: "One domain: target card, independent vs supported tiles, instructional estimate with evidence volume, next checks, observation ledger",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, tutorSlug } = request.params as { learnerId: string; tutorSlug: string };
    if (!isTutorKey(tutorSlug)) {
      return reply.code(404).send({ error: "unknown_tutor", code: "unknown_tutor" });
    }
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const now = new Date();
    const inputs = await loadDomainInputs(access, learnerId, tutorSlug, now, {
      learnerGradeLevel: await learnerGradeLevelOf(learnerId),
    });
    return buildDomainDetail(inputs);
  });

  // ---- BK-F2 / G3: one domain's skill tiles, paged / filtered / searchable ----
  // Adult callers receive the full SkillTile shape (matching buildDomainDetail).
  // Learner ("self") Path reads resolve active learner identity via the
  // authenticated relationship and receive a learner-safe projection omitting
  // adult-only clinical/grade/score fields while retaining explicit
  // no-evidence states, per-skill source, and keyset paging.
  app.get("/api/learning/learners/:learnerId/adaptive/domains/:tutorSlug/skills", {
    schema: {
      tags: ["Adaptive"],
      operationId: "listAdaptiveDomainSkills",
      summary: "One domain's skill tiles with catalogue labels and sub-domains: keyset paging, filters (subject, subDomain, grade, state) and search",
      response: { 200: LOOSE, 401: LOOSE, 404: LOOSE, 422: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId: rawLearnerId, tutorSlug } = request.params as { learnerId: string; tutorSlug: string };
    if (!isTutorKey(tutorSlug)) {
      return reply.code(404).send({ error: "unknown_tutor", code: "unknown_tutor" });
    }
    let learnerId = rawLearnerId;
    const auth = await extractAuth(request);
    if (auth?.sub && String(auth.role ?? "").toUpperCase() === "LEARNER") {
      const claimLearnerId = (auth as { learnerId?: unknown }).learnerId;
      if (rawLearnerId === "me") {
        if (typeof claimLearnerId === "string" && claimLearnerId.length > 0) {
          learnerId = claimLearnerId;
        } else {
          const [selfRow] = await db
            .select({ id: learners.id })
            .from(learners)
            .where(
              auth.tenantId
                ? and(eq(learners.userId, auth.sub), eq(learners.tenantId, auth.tenantId))
                : eq(learners.userId, auth.sub),
            )
            .limit(1);
          if (selfRow?.id) learnerId = selfRow.id;
        }
      } else if (rawLearnerId === auth.sub) {
        const [directRow] = await db
          .select({ id: learners.id })
          .from(learners)
          .where(eq(learners.id, rawLearnerId))
          .limit(1);
        if (!directRow) {
          const [byUserRow] = await db
            .select({ id: learners.id })
            .from(learners)
            .where(
              auth.tenantId
                ? and(eq(learners.userId, auth.sub), eq(learners.tenantId, auth.tenantId))
                : eq(learners.userId, auth.sub),
            )
            .limit(1);
          if (byUserRow?.id) learnerId = byUserRow.id;
        }
      }
    }
    const access = await requireLearnerAccessTyped(request, reply, db, learnerId);
    if (!access) return;
    reply.header("cache-control", "private, no-store");
    const isSelf = access.relationship === "self";
    const rawQuery = { ...((request.query ?? {}) as Record<string, unknown>) };
    if (isSelf && typeof rawQuery.state === "string") {
      rawQuery.state = rawQuery.state
        .split(",")
        .map((token) => {
          const trimmed = token.trim().toLowerCase();
          if (trimmed === "building_foundation") return "prerequisite_gap";
          if (trimmed === "needs_different_tool") return "access_barrier";
          return token;
        })
        .join(",");
    }
    if (isSelf) {
      // Grade filter is adult-only on learner Path reads; strip if supplied so grade placement is never inferred via filter probing.
      delete rawQuery.grade;
    }
    const parsed = parseSkillListQuery(rawQuery, { withSort: true });
    if (!parsed.ok) {
      return reply.code(422).send({ error: "validation", code: parsed.code, ...(parsed.allowed ? { allowed: parsed.allowed } : {}) });
    }
    const query = parsed.value;
    const catalogue = getSkillCatalogue();
    if (catalogue.state === "unavailable" && needsCatalogue(query.filters)) {
      return reply.code(503).send({ error: "skill_catalogue_unavailable", code: "skill_catalogue_unavailable", retryable: false });
    }
    const requestedSubject = query.filters.subject?.length === 1 ? query.filters.subject[0] : undefined;
    const scopedSubject = isSelf && requestedSubject && (TUTOR_SUBJECTS[tutorSlug] as readonly string[]).includes(requestedSubject)
      ? requestedSubject : undefined;
    let inputs: DomainInputs;
    try {
      inputs = await loadDomainInputs(access, learnerId, tutorSlug, new Date(), {
        learnerGradeLevel: await learnerGradeLevelOf(learnerId),
        scopedSubject,
        scopedSubjectRowKeys: scopedSubject ? query.subjectRowKeys ?? undefined : undefined,
      });
    } catch (err) {
      learningRouteLog.logger.warn({ err, learnerId, tutorSlug }, "domain skills read failed");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
    const tiles = skillTiles({ ...inputs, catalogue });
    const paged = pageTiles(tiles, query, { domainSubjectKey: inputs.subjectKey, tutorKey: tutorSlug, catalogue });
    if (!paged.ok) return reply.code(422).send({ error: "validation", code: paged.code });
    const { items, nextCursor, matched, groups } = paged.value;

    const sourceBySkill = new Map<string, string>();
    const progressBySkill = new Map<string, ReturnType<typeof learnerSkillState>>();
    if (isSelf) {
      for (const r of inputs.masteryRows) {
        if (!sourceBySkill.has(r.skillId)) {
          sourceBySkill.set(r.skillId, r.sourceSurface ?? "lesson_evidence");
          progressBySkill.set(r.skillId, learnerSkillState(r));
        }
      }
    }

    const mapLearnerState = (state: string): string => {
      if (state === "prerequisite_gap") return "building_foundation";
      if (state === "access_barrier") return "needs_different_tool";
      return state;
    };

    const projectedSkills = isSelf
      ? items.map((t) => ({
          skillId: t.skillId,
          label: t.label,
          subject: t.subject,
          subDomain: t.subDomain,
          state: mapLearnerState(t.state),
          learnerProgress: progressBySkill.get(t.skillId) ?? null,
          source: sourceBySkill.get(t.skillId) ?? (t.lastAt ? "lesson_evidence" : "skill_catalogue"),
          independentItems: t.independentItems,
          supportedItems: t.supportedItems,
          unhintedItems: t.unhintedItems,
          lastAt: t.lastAt,
          evidence: t.evidence
            ? {
                observations: t.evidence.observations,
                status: t.evidence.status,
                masteredCurrent: t.evidence.masteredCurrent,
                recencyDays: t.evidence.recencyDays,
                needsRetentionCheck: t.evidence.needsRetentionCheck,
              }
            : null,
        }))
      : items;

    const projectedGroups = isSelf
      ? groups.map((g) => ({
          subDomain: g.subDomain,
          skills: g.skills,
          catalogueSkills: g.catalogueSkills,
          byState: {
            mastered_independent: g.byState.mastered_independent ?? 0,
            mastered_with_support: g.byState.mastered_with_support ?? 0,
            emerging: g.byState.emerging ?? 0,
            building_foundation: g.byState.prerequisite_gap ?? 0,
            needs_different_tool: g.byState.access_barrier ?? 0,
            not_assessed: g.byState.not_assessed ?? 0,
          },
        }))
      : groups;

    const projectedFilters = isSelf
      ? {
          subject: query.filters.subject,
          subDomain: query.filters.subDomain,
          state: query.filters.state ? query.filters.state.map(mapLearnerState) : null,
          q: query.filters.q,
        }
      : query.filters;

    return {
      contract: "adaptive-domain-skills.v1",
      learnerId,
      tutorSlug,
      subject: inputs.subject,
      subjectKey: inputs.subjectKey,
      state: items.length > 0 ? "ok" : "empty",
      reason: items.length > 0 ? null : tiles.length > 0 ? "no_match_for_filter" : "no_evidence_recorded",
      readAt: new Date().toISOString(),
      skills: projectedSkills,
      limit: query.limit,
      nextCursor,
      matched,
      sort: query.sort,
      filters: projectedFilters,
      groups: projectedGroups,
      evidenceWindow: {
        rows: inputs.masteryRows.length,
        rowLimit: DOMAIN_EVIDENCE_ROW_LIMIT,
        truncated: inputs.masteryRows.length >= DOMAIN_EVIDENCE_ROW_LIMIT,
      },
      skillCatalogue: catalogue.state,
    };
  });

  async function sessionSummaryFor(access: { tenantId: string }, learnerId: string, sessionRowRaw: any) {
    const sku = sessionRowRaw.tutorSku as string;
    const tutorKey = (Object.entries(TUTOR_KEY_TO_SKU).find(([, v]) => v === sku)?.[0] ?? null) as TutorKey | null;
    const subject = sessionRowRaw.subject as string;
    const now = new Date();
    const [plan, sessionRows, allSessions, sessionExplanations, recentExplanations, completedCount] = await Promise.all([
      db
        .select({
          lessonSessionId: adaptiveLessonPlans.lessonSessionId,
          createdAt: adaptiveLessonPlans.createdAt,
          instructionContract: adaptiveLessonPlans.instructionContract,
          contractConformance: adaptiveLessonPlans.contractConformance,
          targetStandard: adaptiveLessonPlans.targetStandard,
          contentSource: adaptiveLessonPlans.contentSource,
          foundationPlan: adaptiveLessonPlans.foundationPlan,
        })
        .from(adaptiveLessonPlans)
        .where(and(
          eq(adaptiveLessonPlans.learnerId, learnerId),
          eq(adaptiveLessonPlans.tenantId, access.tenantId),
          eq(adaptiveLessonPlans.lessonSessionId, sessionRowRaw.id),
        ))
        .orderBy(desc(adaptiveLessonPlans.createdAt))
        .limit(1),
      db
        .select()
        .from(adaptiveMasteryEvidence)
        .where(and(
          eq(adaptiveMasteryEvidence.learnerId, learnerId),
          eq(adaptiveMasteryEvidence.tenantId, access.tenantId),
          eq(adaptiveMasteryEvidence.lessonSessionId, sessionRowRaw.id),
        ))
        .limit(100),
      db
        .select({ id: lessonSessions.id, completedAt: lessonSessions.completedAt, masteryAfter: lessonSessions.masteryAfter })
        .from(lessonSessions)
        .where(and(
          eq(lessonSessions.learnerId, learnerId),
          eq(lessonSessions.tenantId, access.tenantId),
          eq(lessonSessions.tutorSku, sku),
          eq(lessonSessions.status, "COMPLETED"),
        ))
        .orderBy(desc(lessonSessions.completedAt))
        .limit(WS8_SESSION_LIMIT),
      db
        .select()
        .from(adaptiveExplainabilityEvents)
        .where(and(
          eq(adaptiveExplainabilityEvents.learnerId, learnerId),
          eq(adaptiveExplainabilityEvents.tenantId, access.tenantId),
          eq(adaptiveExplainabilityEvents.lessonSessionId, sessionRowRaw.id),
        ))
        .orderBy(asc(adaptiveExplainabilityEvents.createdAt))
        .limit(30),
      db
        .select()
        .from(adaptiveExplainabilityEvents)
        .where(and(
          eq(adaptiveExplainabilityEvents.learnerId, learnerId),
          eq(adaptiveExplainabilityEvents.tenantId, access.tenantId),
        ))
        .orderBy(desc(adaptiveExplainabilityEvents.createdAt))
        .limit(12),
      db
        .select({ id: lessonSessions.id })
        .from(lessonSessions)
        .where(and(
          eq(lessonSessions.learnerId, learnerId),
          eq(lessonSessions.tenantId, access.tenantId),
          eq(lessonSessions.tutorSku, sku),
          eq(lessonSessions.status, "COMPLETED"),
        ))
        .limit(500),
    ]);
    return buildSessionAdaptiveSummary({
      session: { ...sessionRow(sessionRowRaw), tutorSlug: tutorKey ?? sku, subject },
      plan: plan[0] ? planRow(plan[0]) : null,
      sessionRows: (sessionRows as any[]).map(masteryRow),
      skillEvidence: deriveSkillEvidenceState(allSessions as any[], { now }),
      sessionExplanations: (sessionExplanations as any[]).map(explanationRow),
      recentExplanations: (recentExplanations as any[]).map(explanationRow),
      sessionsCompleted: (completedCount as any[]).length,
    });
  }

  const SESSION_SELECT = {
    id: lessonSessions.id,
    tutorSku: lessonSessions.tutorSku,
    subject: lessonSessions.subject,
    startedAt: lessonSessions.startedAt,
    completedAt: lessonSessions.completedAt,
    contentSource: lessonSessions.contentSource,
    fallbackReason: lessonSessions.fallbackReason,
    qualityGateResult: lessonSessions.qualityGateResult,
    status: lessonSessions.status,
  };

  // ---- F: one completed session's adult summary --------------------------
  app.get("/api/learning/learners/:learnerId/sessions/:sessionId/adaptive-summary", {
    schema: {
      tags: ["Adaptive"],
      operationId: "getSessionAdaptiveSummary",
      summary: "What the learner did independently, with support, what is uncertain, and what changes next — from stored evidence",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, sessionId } = request.params as { learnerId: string; sessionId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const [row] = await db
      .select(SESSION_SELECT)
      .from(lessonSessions)
      .where(and(eq(lessonSessions.id, sessionId), eq(lessonSessions.learnerId, learnerId), eq(lessonSessions.tenantId, access.tenantId)))
      .limit(1);
    if (!row) return reply.code(404).send({ error: "session_not_found", code: "session_not_found" });
    return sessionSummaryFor(access, learnerId, row);
  });

  // ---- F: the latest completed session (optionally one tutor) ------------
  app.get("/api/learning/learners/:learnerId/adaptive/sessions/latest-summary", {
    schema: {
      tags: ["Adaptive"],
      operationId: "getLatestSessionAdaptiveSummary",
      summary: "Adult summary of the most recent completed lesson session; 404 when none exists (honest absence)",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const { tutor } = request.query as { tutor?: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const conditions = [
      eq(lessonSessions.learnerId, learnerId),
      eq(lessonSessions.tenantId, access.tenantId),
      eq(lessonSessions.status, "COMPLETED"),
    ];
    if (tutor && isTutorKey(tutor)) conditions.push(eq(lessonSessions.tutorSku, TUTOR_KEY_TO_SKU[tutor]));
    const [row] = await db
      .select(SESSION_SELECT)
      .from(lessonSessions)
      .where(and(...conditions))
      .orderBy(desc(lessonSessions.completedAt))
      .limit(1);
    if (!row) {
      return reply.code(404).send({ error: "no_completed_session", code: "no_completed_session", message: "No completed lesson session yet, so there is nothing to summarize." });
    }
    return sessionSummaryFor(access, learnerId, row);
  });

  // ---- Admin 2: contract & cache conformance for the caller's tenant -----
  app.get("/api/learning/admin/adaptive/conformance", {
    schema: {
      tags: ["Adaptive"],
      operationId: "getAdaptiveConformance",
      summary: "Operator proof that no silent path exists: contract binding, served role, verification and cache-receipt counts over a window (tenant-scoped, aggregate only)",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE },
    },
  }, async (request, reply) => {
    const auth = await extractAuth(request);
    if (!auth) return reply.code(401).send({ error: "Unauthorized", code: "UNAUTHORIZED" });
    const role = String((auth as any).role ?? "");
    const isAdmin = role === "PLATFORM_ADMIN" || role === "service" || /ADMIN$/.test(role);
    if (!isAdmin) return reply.code(403).send({ error: "Forbidden", code: "FORBIDDEN" });
    const tenantId = String((auth as any).tenantId ?? "");
    if (!tenantId && role !== "PLATFORM_ADMIN" && role !== "service") {
      return reply.code(403).send({ error: "Forbidden", code: "FORBIDDEN" });
    }
    const days = Math.min(90, Math.max(1, Number((request.query as { days?: string }).days ?? 7) || 7));
    const since = new Date(Date.now() - days * 86_400_000);
    const conditions = [eq(lessonSessions.contentType, "LESSON"), gte(lessonSessions.startedAt, since)];
    if (tenantId) conditions.push(eq(lessonSessions.tenantId, tenantId));
    const rows = await db
      .select({
        contentSource: lessonSessions.contentSource,
        fallbackReason: lessonSessions.fallbackReason,
        qualityGateResult: lessonSessions.qualityGateResult,
      })
      .from(lessonSessions)
      .where(and(...conditions))
      .limit(5000);
    return {
      tenantScope: tenantId || "platform",
      generatedAt: new Date().toISOString(),
      counts: summarizeConformance(rows as any[], days),
    };
  });

  // ---- Admin 3: teacher objective pin/unpin on the learner's domain ----
  // Server-side gate (D04 projection): the caller must be a teacher (or
  // district authority) whose brain-lens capability for `curriculum.pin`
  // is `edit`. District-managed targets report a lock — a pin there is a
  // 403 district_managed_lock, never a silent write.
  app.post("/api/learning/learners/:learnerId/adaptive/domains/:tutorSlug/objective-pin", {
    schema: {
      tags: ["Adaptive"],
      operationId: "pinTeacherObjective",
      summary: "Pin the learner's current target objective for a domain (teacher)",
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const learnerId = (request.params as any).learnerId;
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const auth = (request as any).auth ?? {};
    const role = String(auth.role ?? "");
    const isTeacher = role === "TEACHER" || role === "teacher";
    const isDistrictAuthority = role === "DISTRICT_ADMIN" || role === "SCHOOL_ADMIN" || role === "PLATFORM_ADMIN" || role === "service";
    if (!isTeacher && !isDistrictAuthority) {
      return reply.code(403).send({ error: "Forbidden", code: "pin_not_permitted" });
    }
    const tutorSlug = (request.params as any).tutorSlug;
    const body = (request.body ?? {}) as { objectiveId?: string; objectiveSnapshot?: Record<string, unknown>; districtManaged?: boolean };
    if (typeof body.objectiveId !== "string" || !body.objectiveId) {
      return reply.code(400).send({ error: "Bad request", code: "objective_required" });
    }
    // District-managed lock: a district-authored objective may not be
    // overridden by a class-teacher pin.
    if (body.districtManaged === true && !isDistrictAuthority) {
      return reply.code(403).send({ error: "Forbidden", code: "district_managed_lock" });
    }
    const [row] = await db
      .insert(teacherObjectivePins)
      .values({
        tenantId: access.tenantId,
        learnerId,
        tutorSlug,
        objectiveId: body.objectiveId,
        objectiveSnapshot: body.objectiveSnapshot ?? null,
        pinnedBy: auth.sub,
      })
      .onConflictDoUpdate({
        target: [teacherObjectivePins.learnerId, teacherObjectivePins.tutorSlug],
        set: {
          objectiveId: body.objectiveId,
          objectiveSnapshot: body.objectiveSnapshot ?? null,
          pinnedBy: auth.sub,
          pinnedAt: new Date(),
        },
      })
      .returning({ id: teacherObjectivePins.id, pinnedAt: teacherObjectivePins.pinnedAt });
    await emitLessonAudit({
      db, request, eventType: "TEACHER_OBJECTIVE_PINNED", tenantId: access.tenantId,
      learnerId, sessionId: null,
      details: { tutorSlug, objectiveId: body.objectiveId, pinId: row.id },
    });
    return { pin: { id: row.id, tutorSlug, objectiveId: body.objectiveId, pinnedAt: row.pinnedAt.toISOString() } };
  });

  app.delete("/api/learning/learners/:learnerId/adaptive/domains/:tutorSlug/objective-pin", {
    schema: {
      tags: ["Adaptive"],
      operationId: "unpinTeacherObjective",
      summary: "Remove the teacher pin for a learner domain",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE },
    },
  }, async (request, reply) => {
    const learnerId = (request.params as any).learnerId;
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const auth = (request as any).auth ?? {};
    const role = String(auth.role ?? "");
    const isTeacher = role === "TEACHER" || role === "teacher";
    const isDistrictAuthority = role === "DISTRICT_ADMIN" || role === "SCHOOL_ADMIN" || role === "PLATFORM_ADMIN" || role === "service";
    if (!isTeacher && !isDistrictAuthority) {
      return reply.code(403).send({ error: "Forbidden", code: "pin_not_permitted" });
    }
    const tutorSlug = (request.params as any).tutorSlug;
    await db
      .delete(teacherObjectivePins)
      .where(and(
        eq(teacherObjectivePins.learnerId, learnerId),
        eq(teacherObjectivePins.tutorSlug, tutorSlug),
      ));
    await emitLessonAudit({
      db, request, eventType: "TEACHER_OBJECTIVE_UNPINNED", tenantId: access.tenantId,
      learnerId, sessionId: null,
      details: { tutorSlug },
    });
    return { ok: true };
  });

  app.get("/api/learning/learners/:learnerId/adaptive/objective-pins", {
    schema: {
      tags: ["Adaptive"],
      operationId: "listTeacherObjectivePins",
      summary: "List the learner's active teacher objective pins",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE },
    },
  }, async (request, reply) => {
    const learnerId = (request.params as any).learnerId;
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const rows = await db
      .select({
        tutorSlug: teacherObjectivePins.tutorSlug,
        objectiveId: teacherObjectivePins.objectiveId,
        pinnedAt: teacherObjectivePins.pinnedAt,
        pinnedBy: teacherObjectivePins.pinnedBy,
      })
      .from(teacherObjectivePins)
      .where(eq(teacherObjectivePins.learnerId, learnerId));
    return {
      pins: rows.map((r: any) => ({ ...r, pinnedAt: r.pinnedAt?.toISOString?.() ?? r.pinnedAt })),
    };
  });

}

/** Newest evidence rows a domain's tiles and ledger are built from. */
export const DOMAIN_EVIDENCE_ROW_LIMIT = 200;

/**
 * The per-domain stored-truth loaders behind the Workstream 8 adult read
 * models, shared with the adult oversight read model (routes/adult-oversight)
 * so both read the SAME plan, evidence and revision facts — never a second
 * mastery calculation.
 */
export function createDomainInputLoaders(db: any) {
  const WS8_SESSION_LIMIT = 50;

  async function loadApprovedRevision(learnerId: string, tenantId: string) {
    try {
      const [row] = await db
        .select({
          id: learnerAdaptiveProfiles.id,
          profileVersion: learnerAdaptiveProfiles.profileVersion,
          enrolledGrade: learnerAdaptiveProfiles.enrolledGrade,
          targetCurriculumGrade: learnerAdaptiveProfiles.targetCurriculumGrade,
          curriculumFramework: learnerAdaptiveProfiles.curriculumFramework,
          academicPlacements: learnerAdaptiveProfiles.academicPlacements,
          accessProfile: learnerAdaptiveProfiles.accessProfile,
          cognitiveProfile: learnerAdaptiveProfiles.cognitiveProfile,
          synthesisProfile: learnerAdaptiveProfiles.synthesisProfile,
        })
        .from(learnerAdaptiveProfiles)
        .where(and(
          eq(learnerAdaptiveProfiles.learnerId, learnerId),
          eq(learnerAdaptiveProfiles.tenantId, tenantId),
          eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
        ))
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);
      return row ?? null;
    } catch {
      return null;
    }
  }

  /**
   * WS4 expired-scale passthrough — the claim already reaches learning-svc
   * inside revision.academicPlacements[subjectKey].claim (composed by
   * assessment-svc's adaptive-profile-writer); expiry is authoritative on
   * the immutable artifact row's validityTo. No cross-service call.
   */
  async function scaleClaimFor(revision: any, subjectKey: string | null): Promise<DomainInputs["scaleClaim"]> {
    if (!revision || !subjectKey) return null;
    const placement = (revision.academicPlacements ?? {})[subjectKey];
    const claim = placement?.claim;
    if (!claim || !claim.artifact?.artifactId) return null;
    let artifactRow: { validityTo: Date | null; withdrawnAt: Date | null; approvedAt: Date | null } | undefined;
    try {
      [artifactRow] = await db
        .select({
          validityTo: measurementScaleArtifacts.validityTo,
          withdrawnAt: measurementScaleArtifacts.withdrawnAt,
          approvedAt: measurementScaleArtifacts.approvedAt,
        })
        .from(measurementScaleArtifacts)
        .where(eq(measurementScaleArtifacts.artifactId, claim.artifact.artifactId))
        .limit(1);
    } catch {
      return null; // table unreadable → keep the honest default
    }
    const nowIso = new Date().toISOString();
    if (!artifactRow) {
      return {
        kind: claim.kind ?? null, value: claim.value ?? null,
        resolution: claim.resolution ?? null, artifactId: claim.artifact.artifactId,
        expiresAt: null, withdrawnAt: null, approved: false, now: nowIso,
      };
    }
    return {
      kind: claim.kind ?? null,
      value: claim.value ?? null,
      resolution: claim.resolution ?? null,
      artifactId: claim.artifact.artifactId,
      expiresAt: artifactRow.validityTo ? new Date(artifactRow.validityTo).toISOString() : null,
      withdrawnAt: artifactRow.withdrawnAt ? new Date(artifactRow.withdrawnAt).toISOString() : null,
      approved: !!artifactRow.approvedAt,
      now: nowIso,
    };
  }

  function academicFor(revision: any, subject: string, learnerGradeLevel: string | null): AcademicContextLike | null {
    if (!revision) return null;
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: subject,
      learnerGradeLevel,
      governingRevision: {
        id: revision.id,
        profileVersion: revision.profileVersion,
        enrolledGrade: revision.enrolledGrade,
        targetCurriculumGrade: revision.targetCurriculumGrade,
        curriculumFramework: revision.curriculumFramework,
        academicPlacements: revision.academicPlacements ?? null,
        accessProfile: revision.accessProfile ?? null,
        cognitiveProfile: revision.cognitiveProfile ?? null,
        synthesisProfile: revision.synthesisProfile ?? null,
      },
    });
    return {
      state: ctx.academic.state,
      independentBand: ctx.academic.independentBand,
      supportedBand: ctx.academic.supportedBand,
      instructionalBand: ctx.academic.instructionalBand,
      sufficiency: ctx.academic.sufficiency,
      assessedAt: ctx.academic.assessedAt,
    };
  }

  const sessionRow = (r: any): SessionRowLike => ({
    id: r.id,
    startedAt: toIso(r.startedAt),
    completedAt: toIso(r.completedAt),
    contentSource: r.contentSource ?? null,
    fallbackReason: r.fallbackReason ?? null,
    qualityGateResult: (r.qualityGateResult ?? null) as Record<string, unknown> | null,
  });
  const masteryRow = (r: any): MasteryEvidenceRowLike => ({
    id: r.id,
    skillId: r.skillId,
    standardCode: r.standardCode ?? null,
    outcome: r.outcome,
    attempted: r.attempted,
    correct: r.correct,
    hintsUsed: r.hintsUsed ?? null,
    supportLevel: r.supportLevel ?? null,
    inputMode: r.inputMode ?? null,
    lessonSessionId: r.lessonSessionId,
    createdAt: toIso(r.createdAt),
    modelVersion: r.modelVersion ?? null,
  });
  const planRow = (r: any): LatestPlanLike => ({
    lessonSessionId: r.lessonSessionId,
    createdAt: toIso(r.createdAt),
    contract: (r.instructionContract ?? null) as LessonInstructionContract | null,
    conformance: (r.contractConformance ?? null) as LessonConformanceResult | null,
    targetStandard: (r.targetStandard ?? null) as Record<string, unknown> | null,
    contentSource: r.contentSource ?? null,
    foundationPlan: (r.foundationPlan ?? null) as LatestPlanLike["foundationPlan"],
  });
  const explanationRow = (r: any): ExplanationRowLike => ({
    id: r.id,
    decision: r.decision,
    reason: r.reason ?? null,
    parentFacingSummary: r.parentFacingSummary,
    teacherFacingSummary: r.teacherFacingSummary,
    learnerFacingSummary: r.learnerFacingSummary,
    confidence: r.confidence ?? null,
    createdAt: toIso(r.createdAt),
    lessonSessionId: r.lessonSessionId ?? null,
  });

  /** R6 wiring: the governed external measurement for a domain. Only the
   *  speech (echo) domain has a governed external evidence source today —
   *  the SLP therapist assessment (`therapy_discipline='speech'`). Any row
   *  serves as REPORTED; a completed, instrumented run is MEASURED —
   *  the platform never upgrades a raw upload. */
  async function loadExternalEvidence(
    access: { tenantId: string },
    learnerId: string,
    tutorKey: TutorKey,
    subjectKey: string | null,
  ): Promise<{ instrument: string | null; measuredAt: string | null; verified: boolean } | null> {
    if (subjectKey !== "speech" && tutorKey !== "echo") return null;
    try {
      const [row] = await db
        .select({
          instrumentVersion: therapistAssessments.instrumentVersion,
          completedAt: therapistAssessments.completedAt,
          createdAt: therapistAssessments.createdAt,
        })
        .from(therapistAssessments)
        .where(and(
          eq(therapistAssessments.learnerId, learnerId),
          eq(therapistAssessments.tenantId, access.tenantId),
          eq(therapistAssessments.therapyDiscipline, "speech"),
        ))
        .orderBy(desc(therapistAssessments.createdAt))
        .limit(1);
      if (!row) return null;
      const measuredAt = row.completedAt ? toIso(row.completedAt) : null;
      return {
        instrument: row.instrumentVersion ? "slp_record" : null,
        measuredAt,
        // Governed source: served through the verified therapist-assessment
        // pipeline. A row with no instrument or no completion is a report.
        verified: Boolean(row.instrumentVersion && measuredAt),
      };
    } catch {
      return null;
    }
  }

  async function loadDomainInputs(
    access: { tenantId: string },
    learnerId: string,
    tutorKey: TutorKey,
    now: Date,
    opts: { revision?: any; learnerGradeLevel?: string | null; scopedSubject?: string; scopedSubjectRowKeys?: string[] } = {},
  ): Promise<DomainInputs> {
    const shell = getTutorShell(tutorKey)!;
    const sku = TUTOR_KEY_TO_SKU[tutorKey];
    const subject = opts.scopedSubject ?? shell.subject;
    const subjectKey = canonicalSubjectKey(subject) ?? subject;
    const [sessions, plans, mastery] = await Promise.all([
      db
        .select({
          id: lessonSessions.id,
          startedAt: lessonSessions.startedAt,
          completedAt: lessonSessions.completedAt,
          contentSource: lessonSessions.contentSource,
          fallbackReason: lessonSessions.fallbackReason,
          qualityGateResult: lessonSessions.qualityGateResult,
          masteryAfter: lessonSessions.masteryAfter,
        })
        .from(lessonSessions)
        .where(and(
          eq(lessonSessions.learnerId, learnerId),
          eq(lessonSessions.tenantId, access.tenantId),
          eq(lessonSessions.tutorSku, sku),
          eq(lessonSessions.status, "COMPLETED"),
        ))
        .orderBy(desc(lessonSessions.completedAt))
        .limit(WS8_SESSION_LIMIT),
      db
        .select({
          lessonSessionId: adaptiveLessonPlans.lessonSessionId,
          createdAt: adaptiveLessonPlans.createdAt,
          instructionContract: adaptiveLessonPlans.instructionContract,
          contractConformance: adaptiveLessonPlans.contractConformance,
          targetStandard: adaptiveLessonPlans.targetStandard,
          contentSource: adaptiveLessonPlans.contentSource,
          foundationPlan: adaptiveLessonPlans.foundationPlan,
        })
        .from(adaptiveLessonPlans)
        .where(and(
          eq(adaptiveLessonPlans.learnerId, learnerId),
          eq(adaptiveLessonPlans.tenantId, access.tenantId),
          eq(adaptiveLessonPlans.tutorKey, tutorKey),
        ))
        .orderBy(desc(adaptiveLessonPlans.createdAt))
        .limit(1),
      db
        .select()
        .from(adaptiveMasteryEvidence)
        .where(and(
          eq(adaptiveMasteryEvidence.learnerId, learnerId),
          eq(adaptiveMasteryEvidence.tenantId, access.tenantId),
          opts.scopedSubjectRowKeys
            ? inArray(adaptiveMasteryEvidence.subjectKey, opts.scopedSubjectRowKeys)
            : eq(adaptiveMasteryEvidence.subjectKey, subjectKey),
        ))
        .orderBy(desc(adaptiveMasteryEvidence.createdAt))
        .limit(DOMAIN_EVIDENCE_ROW_LIMIT),
    ]);
    const sessionIds = (sessions as any[]).map((s) => s.id);
    const explanations = sessionIds.length
      ? await db
          .select()
          .from(adaptiveExplainabilityEvents)
          .where(and(
            eq(adaptiveExplainabilityEvents.learnerId, learnerId),
            eq(adaptiveExplainabilityEvents.tenantId, access.tenantId),
            inArray(adaptiveExplainabilityEvents.lessonSessionId, sessionIds.slice(0, 10)),
          ))
          .orderBy(desc(adaptiveExplainabilityEvents.createdAt))
          .limit(30)
      : [];
    const revision = opts.revision === undefined ? await loadApprovedRevision(learnerId, access.tenantId) : opts.revision;
    // R7: any PROPOSED revision under review — labelled separately from the
    // approved active one, never blended. Unreachable → null.
    let proposed: { profileVersion: number; revisionId: string | null } | null = null;
    try {
      const [row] = await db
        .select({ id: learnerAdaptiveProfiles.id, profileVersion: learnerAdaptiveProfiles.profileVersion })
        .from(learnerAdaptiveProfiles)
        .where(and(
          eq(learnerAdaptiveProfiles.learnerId, learnerId),
          eq(learnerAdaptiveProfiles.tenantId, access.tenantId),
          eq(learnerAdaptiveProfiles.reviewStatus, "pending_review"),
        ))
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);
      if (row) proposed = { profileVersion: row.profileVersion, revisionId: row.id };
    } catch {
      proposed = null;
    }
    // D01: the open (or latest) entry-check session + durable evidence for
    // this domain — the policy registry decides availability; absent rows
    // stay honest (session null, evidence []).
    const ecPolicy = entryCheckPolicyFor(subjectKey);
    let ecSession: { id: string; status: string } | null = null;
    let ecEvidence: { constructId: string; evidenceClass: "provisional" | "not_assessed"; createdAt: string | null }[] = [];
    if (ecPolicy) {
      const [sess] = await db
        .select({ id: entryCheckSessions.id, status: entryCheckSessions.status })
        .from(entryCheckSessions)
        .where(and(
          eq(entryCheckSessions.learnerId, learnerId),
          eq(entryCheckSessions.tenantId, access.tenantId),
          eq(entryCheckSessions.domain, subjectKey),
        ))
        .orderBy(desc(entryCheckSessions.createdAt))
        .limit(1);
      if (sess) ecSession = sess;
      ecEvidence = (await db
        .select({
          constructId: entryCheckEvidence.constructId,
          evidenceClass: entryCheckEvidence.evidenceClass,
          createdAt: entryCheckEvidence.createdAt,
        })
        .from(entryCheckEvidence)
        .where(and(
          eq(entryCheckEvidence.learnerId, learnerId),
          eq(entryCheckEvidence.tenantId, access.tenantId),
          eq(entryCheckEvidence.domain, subjectKey),
        ))).map((e: any) => ({ ...e, createdAt: e.createdAt?.toISOString?.() ?? e.createdAt ?? null }));
    }
    return {
      tutorSlug: tutorKey,
      subject,
      subjectKey: canonicalSubjectKey(subject),
      scoringMode: shell.scoringMode,
      latestPlan: plans[0] ? planRow(plans[0]) : null,
      masteryRows: (mastery as any[]).map(masteryRow),
      skillEvidence: deriveSkillEvidenceState(sessions as any[], { now }),
      academic: academicFor(revision, shell.subject, opts.learnerGradeLevel ?? null),
      scaleClaim: await scaleClaimFor(revision, subjectKey ?? null),
      sessions: (sessions as any[]).map(sessionRow),
      explanations: (explanations as any[]).map(explanationRow),
      entryCheck: {
        policyVersion: ecPolicy?.version ?? null,
        session: ecSession,
        evidence: ecEvidence,
      },
      externalEvidence: await loadExternalEvidence(access, learnerId, tutorKey, subjectKey ?? null),
      // BK-F2: tiles and ledger rows carry the catalogue's readable fields.
      catalogue: getSkillCatalogue(),
      revisions:
        revision || proposed
          ? {
              active: revision ? { profileVersion: revision.profileVersion, revisionId: revision.id } : null,
              proposed,
            }
          : null,
      now,
    };
  }

  async function learnerGradeLevelOf(learnerId: string): Promise<string | null> {
    const [row] = await db.select({ gradeLevel: learners.gradeLevel }).from(learners).where(eq(learners.id, learnerId)).limit(1);
    return (row?.gradeLevel as string | null) ?? null;
  }

  return {
    WS8_SESSION_LIMIT,
    loadApprovedRevision,
    scaleClaimFor,
    academicFor,
    loadExternalEvidence,
    loadDomainInputs,
    learnerGradeLevelOf,
    sessionRow,
    masteryRow,
    planRow,
    explanationRow,
  };
}
