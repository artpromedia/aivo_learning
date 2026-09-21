import { FastifyInstance } from "fastify";
import { eq, and, gte, desc } from "drizzle-orm";
import { learnerStreaks, learnerBadges, learnerMilestones, brainStates, lessonSessions, parentAssessments } from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import {
  authorizeLearnerRead,
  PROGRESS_READ,
  CLINICAL_PROFILE_READ,
} from "../lib/learner-read-access.js";
import { deriveBrainProfile } from "../lib/derive-brain-profile.js";
import { normalizeMasteryPct } from "../lib/mastery.js";
import {
  getLearnersByLearnerIdEngagementSchema,
  getLearnersByLearnerIdMasterySchema,
  getLearnersByLearnerIdBrainSchema,
  getLearnersByLearnerIdLessonRunsSchema,
  getLearnersByLearnerIdDashboardSchema,
} from "./schemas.js";

const SKU_TO_TUTOR: Record<string, string> = {
  ADDON_TUTOR_MATH: "nova", ADDON_TUTOR_ELA: "sage", ADDON_TUTOR_SCIENCE: "spark",
};
const SUBJECT_NORMALIZE: Record<string, string> = {
  Mathematics: "math", "English Language Arts": "ela", "Reading & Writing": "ela",
  Science: "science", History: "history",
};
function lessonRunStatus(s: string | null): "ready" | "in_progress" | "completed" {
  if (s === "COMPLETED") return "completed";
  if (s === "IN_PROGRESS" || s === "CONTENT_GENERATING") return "in_progress";
  return "ready";
}

const KNOWN_SUBJECTS = new Set([
  "math", "ela", "science", "history", "coding", "speech", "sel", "geography",
  "music", "pe", "languages", "stem", "life_skills", "creative",
]);
function masteryLevel(pct: number): "new" | "building" | "on_grade" | "advanced" {
  if (pct >= 85) return "advanced";
  if (pct >= 70) return "on_grade";
  if (pct >= 40) return "building";
  return "new";
}

type EngDb = ReturnType<typeof import("@aivo/db").createDb>;

// Single source of truth for the per-learner dashboard reads. Each endpoint
// below is a thin auth wrapper over one of these, and the composite /dashboard
// route runs all three in parallel — so the shapes can never drift apart.
async function loadEngagement(db: EngDb, learnerId: string) {
  const [streak] = await db
    .select()
    .from(learnerStreaks)
    .where(eq(learnerStreaks.learnerId, learnerId))
    .limit(1);
  const badges = await db
    .select({ id: learnerBadges.learnerId })
    .from(learnerBadges)
    .where(eq(learnerBadges.learnerId, learnerId));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - 6);
  const recent = await db
    .select({ createdAt: learnerMilestones.createdAt })
    .from(learnerMilestones)
    .where(and(eq(learnerMilestones.learnerId, learnerId), gte(learnerMilestones.createdAt, weekStart)));

  const week: { date: string; active: boolean }[] = [];
  let lessonsToday = 0;
  for (let i = 6; i >= 0; i--) {
    const day = new Date(today);
    day.setDate(today.getDate() - i);
    const next = new Date(day);
    next.setDate(day.getDate() + 1);
    const count = recent.filter((m) => {
      const c = new Date(m.createdAt as unknown as string);
      return c >= day && c < next;
    }).length;
    week.push({ date: day.toISOString().slice(0, 10), active: count > 0 });
    if (i === 0) lessonsToday = count;
  }

  return {
    learnerId,
    currentStreakDays: streak?.currentStreak ?? 0,
    stars: badges.length,
    minutesToday: lessonsToday * 12,
    lessonsToday,
    week,
  };
}

async function loadMastery(db: EngDb, learnerId: string) {
  const [brain] = await db
    .select({ masteryLevels: brainStates.masteryLevels })
    .from(brainStates)
    .where(eq(brainStates.learnerId, learnerId))
    .limit(1);

  const levels = (brain?.masteryLevels ?? {}) as Record<string, Record<string, number> | number>;
  const skills: { skill: string; subject: string; pct: number; level: string }[] = [];
  const bySubject: { subject: string; pct: number; level: string }[] = [];
  let total = 0;
  let count = 0;
  for (const [rawSubject, val] of Object.entries(levels)) {
    const subject = KNOWN_SUBJECTS.has(rawSubject) ? rawSubject : "math";
    if (typeof val === "number") {
      // Canonical writers (brain-svc clone, mastery-svc aggregate) store 0..1
      // floats; completion-rollup/seed rows are 0..100 — normalize each leaf.
      const pct = normalizeMasteryPct(val);
      bySubject.push({ subject, pct: Math.round(pct), level: masteryLevel(pct) });
      total += pct;
      count += 1;
    } else if (val && typeof val === "object") {
      let sTotal = 0;
      let sCount = 0;
      for (const [skill, raw] of Object.entries(val)) {
        if (typeof raw !== "number") continue;
        const pct = normalizeMasteryPct(raw);
        skills.push({ skill, subject, pct: Math.round(pct), level: masteryLevel(pct) });
        sTotal += pct;
        sCount += 1;
        total += pct;
        count += 1;
      }
      const subjectPct = sCount ? Math.round(sTotal / sCount) : 0;
      bySubject.push({ subject, pct: subjectPct, level: masteryLevel(subjectPct) });
    }
  }
  const overallPct = count ? Math.round(total / count) : 0;
  return { learnerId, overallPct, deltaPct: 0, skills, bySubject };
}

async function loadLessonRuns(db: EngDb, learnerId: string) {
  const rows = await db
    .select()
    .from(lessonSessions)
    .where(eq(lessonSessions.learnerId, learnerId))
    .orderBy(desc(lessonSessions.startedAt))
    .limit(20);

  return rows.map((r) => ({
    id: r.id,
    learnerId: r.learnerId,
    tutorId: SKU_TO_TUTOR[r.tutorSku] ?? "nova",
    subject: SUBJECT_NORMALIZE[r.subject] ?? r.subject.toLowerCase(),
    title: `${r.subject} lesson`,
    status: lessonRunStatus(r.status),
    startedAt: r.startedAt instanceof Date ? r.startedAt.toISOString() : (r.startedAt ?? undefined),
    completedAt: r.completedAt instanceof Date ? r.completedAt.toISOString() : (r.completedAt ?? undefined),
  }));
}

/**
 * Composite engagement summary for the parent dashboard (M4/Phase-2).
 * The frontend's LearnerEngagement shape spans several family-domain tables, so we aggregate them
 * here into one read the BFF can serve directly:
 *   currentStreakDays ← learner_streaks · stars ← learner_badges · week + lessonsToday ← the last
 *   7 days of learner_milestones · minutesToday ← derived from today's lessons.
 */
export async function registerEngagementRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  app.get("/api/family/learners/:learnerId/engagement", { schema: getLearnersByLearnerIdEngagementSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    // READ access: parent-owner, learner self, platform admin, ACCEPTED
    // teacher/caseload relationship, or a caregiver/therapist grant that
    // actually carries a progress permission and has not expired.
    const decision = await authorizeLearnerRead(db, claims, learnerId, PROGRESS_READ);
    if (!decision.allow) {
      return reply.code(403).send({ error: "Access denied", code: decision.reason });
    }
    return loadEngagement(db, learnerId);
  });

  // Composite mastery map: brain_states.mastery_levels (subject → skill → %) → frontend MasteryMap.
  app.get("/api/family/learners/:learnerId/mastery", { schema: getLearnersByLearnerIdMasterySchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId } = request.params as { learnerId: string };
    const decision = await authorizeLearnerRead(db, claims, learnerId, PROGRESS_READ);
    if (!decision.allow) {
      return reply.code(403).send({ error: "Access denied", code: decision.reason });
    }

    return loadMastery(db, learnerId);
  });

  // Composite brain profile: derive comfort + status from real brain state, read the narrative
  // fields (sensory/attention/motivators/…) stored on the brain state → frontend BrainProfile.
  app.get("/api/family/learners/:learnerId/brain", { schema: getLearnersByLearnerIdBrainSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId } = request.params as { learnerId: string };
    // The brain/sensory profile is clinical: only the owner, self, an active
    // caseload therapist, or a caregiver/therapist grant that carries a
    // clinical (support-plan/accommodations) permission may read it. A
    // view-only academic caregiver is intentionally denied here.
    const decision = await authorizeLearnerRead(db, claims, learnerId, CLINICAL_PROFILE_READ);
    if (!decision.allow) {
      return reply.code(403).send({ error: "Access denied", code: decision.reason });
    }

    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId))
      .limit(1);

    // Fill narrative gaps from the parent intake so a brand-new learner (brain
    // not yet built) still renders a real profile — mirrors the web BFF derive.
    const [pa] = await db
      .select({ responses: parentAssessments.responses })
      .from(parentAssessments)
      .where(eq(parentAssessments.learnerId, learnerId))
      .orderBy(desc(parentAssessments.createdAt))
      .limit(1);
    const answers = (pa?.responses ?? undefined) as Record<string, unknown> | undefined;

    return deriveBrainProfile(learnerId, {
      answers,
      brainState: brain
        ? {
            masteryLevels: brain.masteryLevels as Record<string, unknown>,
            activeAccommodations: brain.activeAccommodations,
            activeTutors: brain.activeTutors,
            sensoryProfile: brain.sensoryProfile as { pattern?: string; sensitivities?: string[] } | null,
            approvalStatus: brain.approvalStatus,
          }
        : null,
    });
  });

  // Lesson history: lesson_sessions → frontend LessonRun[].
  app.get("/api/family/learners/:learnerId/lesson-runs", { schema: getLearnersByLearnerIdLessonRunsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId } = request.params as { learnerId: string };
    const decision = await authorizeLearnerRead(db, claims, learnerId, PROGRESS_READ);
    if (!decision.allow) {
      return reply.code(403).send({ error: "Access denied", code: decision.reason });
    }

    return loadLessonRuns(db, learnerId);
  });

  // Composite dashboard read: engagement + mastery + lesson history in ONE
  // round-trip (and one auth + ownership check), so the parent home no longer
  // fans out three separate calls. Delegates to the same loaders as the
  // individual endpoints — the shapes stay identical by construction.
  app.get("/api/family/learners/:learnerId/dashboard", { schema: getLearnersByLearnerIdDashboardSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    // Dashboard = engagement + mastery + lesson history (progress-scoped; no
    // clinical brain payload), so PROGRESS_READ is the correct gate.
    const decision = await authorizeLearnerRead(db, claims, learnerId, PROGRESS_READ);
    if (!decision.allow) {
      return reply.code(403).send({ error: "Access denied", code: decision.reason });
    }
    const [engagement, mastery, lessonRuns] = await Promise.all([
      loadEngagement(db, learnerId),
      loadMastery(db, learnerId),
      loadLessonRuns(db, learnerId),
    ]);
    return { engagement, mastery, lessonRuns };
  });
}
