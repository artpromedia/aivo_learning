import { FastifyInstance } from "fastify";
import { eq, and, gte, lte, desc } from "drizzle-orm";
import { learnerStreaks, learnerBadges, learnerMilestones, brainStates, lessonSessions, parentAssessments, learners } from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import {
  authorizeLearnerRead,
  PROGRESS_READ,
  CLINICAL_PROFILE_READ,
} from "../lib/learner-read-access.js";
import { deriveBrainProfile } from "../lib/derive-brain-profile.js";
import { normalizeMasteryPct } from "../lib/mastery.js";
import { getSkillCatalogue, type CatalogueFrameworkRef } from "../lib/skill-catalogue.js";
import { parentPlacementDeferral } from "../lib/placement-deferral.js";
import {
  getLearnersByLearnerIdEngagementSchema,
  getLearnersByLearnerIdMasterySchema,
  getLearnersByLearnerIdBrainSchema,
  getLearnersByLearnerIdLessonRunsSchema,
  getLearnersByLearnerIdDashboardSchema,
} from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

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
  "math", "ela", "reading", "writing", "science", "history", "social_studies", "social-studies",
  "coding", "speech", "sel", "geography", "music", "pe", "physical_education", "physical-education",
  "languages", "world_languages", "world-languages", "stem", "engineering",
  "life_skills", "life-skills", "executive_function", "executive-function", "creative", "art",
]);

const SUBJECT_ALIAS_MAP: Record<string, string> = {
  mathematics: "math",
  "english language arts": "ela",
  "reading & writing": "ela",
  "ela.reading": "reading",
  "ela.writing": "writing",
  "social studies": "social_studies",
  "social-studies": "social_studies",
  "world languages": "languages",
  "world-languages": "languages",
  "physical education": "pe",
  "physical-education": "pe",
  "life-skills": "life_skills",
  "executive-function": "executive_function",
  "speech & language": "speech",
  "social-emotional": "sel",
};

function resolveCanonicalSubject(rawSubject: string): { subject: string; mapped: boolean } {
  const trimmed = rawSubject.trim();
  const lower = trimmed.toLowerCase();
  if (SUBJECT_ALIAS_MAP[lower]) return { subject: SUBJECT_ALIAS_MAP[lower]!, mapped: true };
  if (KNOWN_SUBJECTS.has(lower)) return { subject: lower, mapped: true };
  // PR-03: never silently relabel an unrecognized subject key as "math".
  return { subject: trimmed || "unmapped", mapped: false };
}

const GRADE_ORDER = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
function parseGradeIndex(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const u = raw.trim().toUpperCase().replace(/^GRADE\s+/i, "");
  if (u === "K" || u === "KINDERGARTEN" || u === "0") return 0;
  const idx = GRADE_ORDER.indexOf(u);
  if (idx >= 0) return idx;
  const m = u.match(/^(\d{1,2})/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 0 && n <= 12 ? n : null;
}

function masteryLevel(
  pct: number,
  skillGradeBand?: string | null,
  enrolledGradeBand?: string | null,
): "new" | "building" | "on_grade" | "advanced" {
  const skillIdx = parseGradeIndex(skillGradeBand);
  const enrolledIdx = parseGradeIndex(enrolledGradeBand);
  // PR-03: a high score on a below-enrolled-grade skill is foundational progress
  // ("building"), never "on_grade" or "advanced" attainment at the enrolled grade.
  if (skillIdx !== null && enrolledIdx !== null && skillIdx < enrolledIdx) {
    return pct >= 40 ? "building" : "new";
  }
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

/**
 * C8 (mobile LearnerDetail / ParentReports): measured engagement aggregates
 * and a week-over-week trend, from stored lesson sessions only.
 *
 * Everything here is a count or a sum over this one learner's rows (no
 * cohort, so no k-threshold applies; nothing about other learners is read).
 * Rules that keep it honest:
 *  - minutes are summed only over sessions whose duration was MEASURED
 *    (completed_at, or a non-zero duration_seconds); `minutes.*` is null when
 *    no session in that window has a measured duration — never 0-as-unknown;
 *    `measuredSessions` / `unmeasuredSessions` say how complete a sum is;
 *  - a trend is only stated when BOTH weeks have data; otherwise null with
 *    `trendReason: "insufficient_history"`;
 *  - the legacy `minutesToday` (lessons today × 12) is an estimate, flagged
 *    by `minutesTodayIsEstimate: true`; the measured figure is
 *    `aggregates.minutes.today`.
 * Day boundaries are the server's local midnight, the same boundaries the
 * legacy `week` strip uses.
 */
export type TrendDirection = "up" | "down" | "flat";

export function trendOf(current: number | null, previous: number | null): TrendDirection | null {
  if (current === null || previous === null) return null;
  if (current === previous) return "flat";
  return current > previous ? "up" : "down";
}

export function measuredMinutes(row: { startedAt: Date | string; completedAt: Date | string | null; durationSeconds: number | null }): number | null {
  if (row.completedAt) {
    const ms = new Date(row.completedAt).getTime() - new Date(row.startedAt).getTime();
    if (Number.isFinite(ms) && ms >= 0) return ms / 60_000;
  }
  if (typeof row.durationSeconds === "number" && row.durationSeconds > 0) return row.durationSeconds / 60;
  return null;
}

async function loadEngagementAggregates(db: EngDb, learnerId: string, now: Date = new Date()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const thisWeekStart = new Date(today);
  thisWeekStart.setDate(today.getDate() - 6);
  const prevWeekStart = new Date(thisWeekStart);
  prevWeekStart.setDate(thisWeekStart.getDate() - 7);
  const rows = await db
    .select({
      startedAt: lessonSessions.startedAt,
      completedAt: lessonSessions.completedAt,
      durationSeconds: lessonSessions.durationSeconds,
    })
    .from(lessonSessions)
    .where(and(eq(lessonSessions.learnerId, learnerId), gte(lessonSessions.startedAt, prevWeekStart), lte(lessonSessions.startedAt, now)))
    .orderBy(desc(lessonSessions.startedAt));

  type Bucket = { sessions: number; completed: number; minutes: number; measured: number; unmeasured: number; days: Set<string> };
  const empty = (): Bucket => ({ sessions: 0, completed: 0, minutes: 0, measured: 0, unmeasured: 0, days: new Set() });
  const week = empty();
  const prev = empty();
  const day = empty();
  for (const r of rows as Array<{ startedAt: Date; completedAt: Date | null; durationSeconds: number | null }>) {
    const at = new Date(r.startedAt);
    const buckets = at >= thisWeekStart ? [week, ...(at >= today ? [day] : [])] : [prev];
    const mins = measuredMinutes(r);
    for (const b of buckets) {
      b.sessions += 1;
      if (r.completedAt) b.completed += 1;
      if (mins === null) b.unmeasured += 1;
      else {
        b.measured += 1;
        b.minutes += mins;
      }
      b.days.add(`${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`);
    }
  }
  const minutesOf = (b: Bucket) => (b.measured > 0 ? Math.round(b.minutes) : null);
  const hasHistory = prev.sessions > 0 && week.sessions > 0;
  const newest = (rows as Array<{ startedAt: Date }>)[0]?.startedAt ?? null;
  return {
    window: { days: 7, thisWeekFrom: thisWeekStart.toISOString(), previousWeekFrom: prevWeekStart.toISOString(), to: now.toISOString() },
    sessions: { today: day.sessions, thisWeek: week.sessions, previousWeek: prev.sessions },
    lessonsCompleted: { today: day.completed, thisWeek: week.completed, previousWeek: prev.completed },
    activeDays: { thisWeek: week.days.size, previousWeek: prev.days.size },
    minutes: {
      today: minutesOf(day),
      thisWeek: minutesOf(week),
      previousWeek: minutesOf(prev),
      measuredSessions: { thisWeek: week.measured, previousWeek: prev.measured },
      unmeasuredSessions: { thisWeek: week.unmeasured, previousWeek: prev.unmeasured },
    },
    trend: {
      lessonsCompleted: hasHistory ? trendOf(week.completed, prev.completed) : null,
      activeDays: hasHistory ? trendOf(week.days.size, prev.days.size) : null,
      minutes: hasHistory ? trendOf(minutesOf(week), minutesOf(prev)) : null,
      trendReason: hasHistory ? null : ("insufficient_history" as const),
    },
    sourceAsOf: newest ? new Date(newest).toISOString() : null,
  };
}

/** One /mastery skill row: the legacy fields plus (BK-F2) the catalogue's
 *  readable fields — null when the mastery key is not a catalogue skill id.
 *  `subject` stays the legacy brain-state bucket; the catalogue's canonical
 *  subject is `catalogueSubject`. */
interface MasterySkillRow {
  skill: string;
  subject: string;
  subjectMapped?: boolean;
  pct: number;
  level: string;
  proficiencyBand?: "emerging" | "developing" | "proficient" | "strong";
  gradeAlignment?: "below_enrolled_grade" | "at_enrolled_grade" | "above_enrolled_grade" | "unmapped";
  label: string | null;
  catalogueSubject: string | null;
  subDomain: string | null;
  gradeBand: string | null;
  frameworkRefs: CatalogueFrameworkRef[] | null;
}

function proficiencyBandOf(pct: number): "emerging" | "developing" | "proficient" | "strong" {
  if (pct >= 85) return "strong";
  if (pct >= 70) return "proficient";
  if (pct >= 40) return "developing";
  return "emerging";
}

async function loadMastery(db: EngDb, learnerId: string) {
  const [brain] = await db
    .select({
      masteryLevels: brainStates.masteryLevels,
      updatedAt: brainStates.updatedAt,
    })
    .from(brainStates)
    .where(eq(brainStates.learnerId, learnerId))
    .limit(1);

  let enrolledGradeBand: string | null = null;
  try {
    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    const align =
      learnerRow?.curriculumAlignment && typeof learnerRow.curriculumAlignment === "object"
        ? (learnerRow.curriculumAlignment as Record<string, unknown>)
        : null;
    enrolledGradeBand =
      (typeof align?.grade_band === "string" ? align.grade_band : null) ??
      learnerRow?.gradeLevel ??
      null;
  } catch {
    enrolledGradeBand = null;
  }
  const enrolledIdx = parseGradeIndex(enrolledGradeBand);

  const catalogue = getSkillCatalogue();
  const levels = (brain?.masteryLevels ?? {}) as Record<string, Record<string, number> | number>;
  const skills: MasterySkillRow[] = [];
  const bySubject: { subject: string; subjectMapped?: boolean; pct: number; level: string }[] = [];
  let total = 0;
  let count = 0;
  for (const [rawSubject, val] of Object.entries(levels)) {
    const { subject, mapped: subjectMapped } = resolveCanonicalSubject(rawSubject);
    if (typeof val === "number" && Number.isFinite(val)) {
      // Canonical writers (brain-svc clone, mastery-svc aggregate) store 0..1
      // floats; completion-rollup/seed rows are 0..100 — normalize each leaf.
      const pct = normalizeMasteryPct(val);
      bySubject.push({
        subject,
        subjectMapped,
        pct: Math.round(pct),
        level: masteryLevel(pct, null, enrolledGradeBand),
      });
      total += pct;
      count += 1;
    } else if (val && typeof val === "object") {
      let sTotal = 0;
      let sCount = 0;
      let allSkillsBelowGrade = true;
      let anySkillGradeKnown = false;
      for (const [skill, raw] of Object.entries(val)) {
        if (typeof raw !== "number" || !Number.isFinite(raw)) continue;
        const pct = normalizeMasteryPct(raw);
        const fields = catalogue.fieldsFor(skill);
        const skillIdx = parseGradeIndex(fields.gradeBand);
        let gradeAlignment: MasterySkillRow["gradeAlignment"] = "unmapped";
        if (skillIdx !== null && enrolledIdx !== null) {
          anySkillGradeKnown = true;
          if (skillIdx < enrolledIdx) {
            gradeAlignment = "below_enrolled_grade";
          } else {
            allSkillsBelowGrade = false;
            gradeAlignment = skillIdx === enrolledIdx ? "at_enrolled_grade" : "above_enrolled_grade";
          }
        } else {
          allSkillsBelowGrade = false;
        }
        skills.push({
          skill,
          subject,
          subjectMapped,
          pct: Math.round(pct),
          level: masteryLevel(pct, fields.gradeBand, enrolledGradeBand),
          proficiencyBand: proficiencyBandOf(pct),
          gradeAlignment,
          label: fields.label,
          catalogueSubject: fields.subject,
          subDomain: fields.subDomain,
          gradeBand: fields.gradeBand,
          frameworkRefs: fields.frameworkRefs,
        });
        sTotal += pct;
        sCount += 1;
        total += pct;
        count += 1;
      }
      // PR-02: never emit a fabricated 0% subject row when a nested subject map has no numeric evidence.
      if (sCount > 0) {
        const subjectPct = Math.round(sTotal / sCount);
        const effectiveSubjectGrade =
          anySkillGradeKnown && allSkillsBelowGrade && enrolledIdx !== null && enrolledIdx > 0
            ? GRADE_ORDER[enrolledIdx - 1]
            : enrolledGradeBand;
        bySubject.push({
          subject,
          subjectMapped,
          pct: subjectPct,
          level: masteryLevel(subjectPct, effectiveSubjectGrade, enrolledGradeBand),
        });
      }
    }
  }
  const overallPct = count ? Math.round(total / count) : 0;

  // PR-02: compute longitudinal delta only when comparable baseline/prior session mastery exists.
  let computedDeltaPct: number | null = null;
  let deltaReason: "compared_to_earliest_session" | "no_comparable_baseline" = "no_comparable_baseline";
  if (count > 0) {
    try {
      const sessionRows = await db
        .select({
          masteryAfter: lessonSessions.masteryAfter,
          startedAt: lessonSessions.startedAt,
        })
        .from(lessonSessions)
        .where(eq(lessonSessions.learnerId, learnerId))
        .orderBy(desc(lessonSessions.startedAt))
        .limit(20);
      const withScores = (sessionRows as Array<{ masteryAfter: unknown }>)
        .map((r) => {
          if (!r.masteryAfter || typeof r.masteryAfter !== "object") return null;
          const nums = Object.values(r.masteryAfter as Record<string, unknown>).filter(
            (v): v is number => typeof v === "number" && Number.isFinite(v),
          );
          if (nums.length === 0) return null;
          const avg = nums.reduce((a, b) => a + normalizeMasteryPct(b), 0) / nums.length;
          return Math.round(avg);
        })
        .filter((v): v is number => v !== null);
      if (withScores.length >= 2) {
        const earliest = withScores[withScores.length - 1]!;
        computedDeltaPct = overallPct - earliest;
        deltaReason = "compared_to_earliest_session";
      }
    } catch {
      computedDeltaPct = null;
    }
  }

  return {
    learnerId,
    enrolledGradeBand,
    overallPct,
    deltaPct: computedDeltaPct ?? 0,
    deltaPctValue: computedDeltaPct,
    deltaComparable: computedDeltaPct !== null,
    deltaReason,
    evidenceCount: count,
    sourceAsOf: brain?.updatedAt instanceof Date ? brain.updatedAt.toISOString() : null,
    skills,
    bySubject,
    skillCatalogue: catalogue.state,
  };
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
    try {
      const [legacy, aggregates] = await Promise.all([loadEngagement(db, learnerId), loadEngagementAggregates(db, learnerId)]);
      // Additive (C8): measured aggregates + trend, the estimate flag, readAt.
      return { ...legacy, minutesTodayIsEstimate: true, aggregates, readAt: new Date().toISOString() };
    } catch (err) {
      familyRouteLog.logger.warn({ err: (err as Error)?.message }, "engagement read unavailable");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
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
            visualIdentity: brain.visualIdentity,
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
    const [engagement, mastery, lessonRuns, learnerRow] = await Promise.all([
      loadEngagement(db, learnerId),
      loadMastery(db, learnerId),
      loadLessonRuns(db, learnerId),
      db.select({ curriculumAlignment: learners.curriculumAlignment }).from(learners).where(eq(learners.id, learnerId)).limit(1),
    ]);
    // Placement deferral (docs/onboarding/part-b-frontend-requests.md item 3):
    // learning-svc's marker on the learner row, read-only, so the parent home
    // can say lessons begin at the start of the enrolled grade while the
    // level check becomes available. Null when no (valid) marker is on file.
    const placementDeferral = parentPlacementDeferral(learnerRow[0]?.curriculumAlignment);
    return { engagement, mastery, lessonRuns, placementDeferral };
  });
}
