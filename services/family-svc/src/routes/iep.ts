import { FastifyInstance } from "fastify";
import { eq, and, desc } from "drizzle-orm";
import {
  iepGoals,
  iepProfiles,
  iepDocuments,
  learners,
  brainStates,
  lessonSessions,
  tutorSessions,
} from "@aivo/db";
import { authenticateRequest, runScoped, verifyLearnerAccess } from "../auth.js";
import {
  CLINICAL_PROFILE_READ,
  IEP_GOALS_READ,
  IEP_PROFILE_READ,
  authorizeLearnerReadTiers,
  sendLearnerReadDenied,
} from "../lib/learner-read-access.js";
import {
  DAPE_LIBRARY,
  DAPE_CATEGORY_LABELS,
  isDapeGoal,
  categoriseDapeGoal,
  pickActivity,
  type DapeCategory,
  type DapeFunctioningTier,
} from "../dape-library.js";
import {
  getIepByLearnerIdGoalsSchema,
  getIepByLearnerIdGoalsByGoalIdSchema,
  getIepByLearnerIdProfileSchema,
  getIepByLearnerIdDocumentsSchema,
  getIepByLearnerIdProgressSchema,
  getIepByLearnerIdReportSchema,
  getIepByLearnerIdDapeProfileSchema,
  getIepByLearnerIdDapeActivitySchema,
  getIepByLearnerIdDapeProgressSchema,
} from "./schemas.js";
import { canonicalFamilyIep } from "../lib/canonical-family-iep.js";
import { familyIepAccessDenial } from "../lib/parent-iep-reports.js";

interface LearnerId {
  learnerId: string;
}

interface GoalIdParams extends LearnerId {
  goalId: string;
}

function extractBrainMastery(
  brainState: { masteryLevels: unknown } | undefined,
): Record<string, number> {
  if (!brainState) return {};
  const levels = (brainState.masteryLevels as Record<string, unknown>) || {};
  const result: Record<string, number> = {};
  for (const [key, val] of Object.entries(levels)) {
    if (typeof val === "number") {
      result[key] = val;
    } else if (typeof val === "object" && val !== null) {
      const inner = val as Record<string, number>;
      const values = Object.values(inner).filter((v) => typeof v === "number");
      if (values.length > 0) {
        result[key] = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
      }
    }
  }
  return result;
}

export async function registerIepRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  app.get(
    "/api/family/iep/:learnerId/goals",
    { schema: getIepByLearnerIdGoalsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (decision 3, workstream G): IEP goal text is the IEP_GOALS_READ
      // category (the same policy as GET /progress) — a grant must carry the
      // goals key; revoked / suspended / expired grants deny typed.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, IEP_GOALS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, readDecision.via);
      if (planDenial) return reply.code(403).send(planDenial);

      const canonical = await canonicalFamilyIep(db, claims, learnerId);
      if (canonical) return canonical.goals;
      return db
        .select()
        .from(iepGoals)
        .where(eq(iepGoals.learnerId, learnerId))
        .orderBy(desc(iepGoals.createdAt));
    },
  );

  app.get(
    "/api/family/iep/:learnerId/goals/:goalId",
    { schema: getIepByLearnerIdGoalsByGoalIdSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId, goalId } = request.params as GoalIdParams;
      // READ (decision 3, workstream G): one IEP goal — IEP_GOALS_READ.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, IEP_GOALS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, readDecision.via);
      if (planDenial) return reply.code(403).send(planDenial);

      const canonical = await canonicalFamilyIep(db, claims, learnerId);
      if (canonical) {
        const goal = canonical.goals.find(g => g.id === goalId || (g.sourceTable === "iep_goals" && g.sourceId === goalId));
        return goal ?? reply.code(404).send({ error: "Goal not found", code: "goal_not_found" });
      }
      const goal = await db
        .select()
        .from(iepGoals)
        .where(and(eq(iepGoals.id, goalId), eq(iepGoals.learnerId, learnerId)));
      if (goal.length === 0) return reply.code(404).send({ error: "Goal not found", code: "goal_not_found" });

      return goal[0];
    },
  );

  app.get(
    "/api/family/iep/:learnerId/profile",
    { schema: getIepByLearnerIdProfileSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (C01): the IEP profile is a clinical record — parent-owner, self,
      // an ACCEPTED teacher link (the accommodations a teacher implements), an
      // active caseload, or a caregiver/therapist grant carrying a
      // clinical-category permission. Academic-only grants are denied.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, IEP_PROFILE_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, readDecision.via);
      if (planDenial) return reply.code(403).send(planDenial);

      const canonical = await canonicalFamilyIep(db, claims, learnerId, "profile");
      if (canonical) return canonical.profile;
      const profiles = await db
        .select()
        .from(iepProfiles)
        .where(eq(iepProfiles.learnerId, learnerId))
        .orderBy(desc(iepProfiles.createdAt));

      return profiles[0] || null;
    },
  );

  app.get(
    "/api/family/iep/:learnerId/documents",
    { schema: getIepByLearnerIdDocumentsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (decision 3, workstream G): the uploaded IEP documents are the
      // full IEP record (eligibility, disability category, services), so they
      // are decided on the clinical IEP_PROFILE_READ policy, like
      // GET /profile — a caregiver grant must carry a clinical-category key;
      // an academic or view-only grant is denied `policy.denied_sensitivity`.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, IEP_PROFILE_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, readDecision.via);
      if (planDenial) return reply.code(403).send(planDenial);

      const canonical = await canonicalFamilyIep(db, claims, learnerId, "documents");
      if (canonical) return canonical.documents;
      return db
        .select()
        .from(iepDocuments)
        .where(eq(iepDocuments.learnerId, learnerId))
        .orderBy(desc(iepDocuments.uploadedAt));
    },
  );

  app.get(
    "/api/family/iep/:learnerId/progress",
    { schema: getIepByLearnerIdProgressSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (C01): IEP goal progress requires the goals action
      // (`*.goals.view`) — a zero-permission or schedule-only grant does not
      // learn that goals exist.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, IEP_GOALS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, readDecision.via);
      if (planDenial) return reply.code(403).send(planDenial);

      const canonical = await canonicalFamilyIep(db, claims, learnerId);
      if (canonical) return { learnerId, totalGoals: canonical.goals.length, activeGoals: canonical.goals.length, brainStateVersion: null,
        goals: canonical.goals.map(g => ({ goalId: g.id, goalText: g.goalText, domain: g.domain, baseline: g.baseline, targetCriteria: g.targetCriteria,
          currentValue: null, currentProgress: null, progressPercent: null, trend: null, status: g.status, progressStatus: g.progressStatus, narrative: g.narrative })) };
      const goals = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));

      const brainRows = await db
        .select()
        .from(brainStates)
        .where(eq(brainStates.learnerId, learnerId));

      const masteryMap = extractBrainMastery(
        brainRows[0] as { masteryLevels: unknown } | undefined,
      );

      const goalProgress = goals.map((goal) => {
        const domain = goal.domain || "";
        const currentMastery = masteryMap[domain] || 0;
        const baselineVal = parseFloat(goal.baseline || "0") || 0;
        const targetVal = parseFloat(goal.targetCriteria || "100") || 100;
        const range = targetVal - baselineVal;
        const progressPct =
          range > 0
            ? Math.min(100, Math.max(0, ((currentMastery - baselineVal) / range) * 100))
            : 0;

        let trend: "improving" | "stable" | "declining" = "stable";
        if ((goal.currentProgress ?? 0) > 0) {
          if (currentMastery > (goal.currentProgress ?? 0)) trend = "improving";
          else if (currentMastery < (goal.currentProgress ?? 0)) trend = "declining";
        }

        return {
          goalId: goal.id,
          goalText: goal.goalText,
          domain: goal.domain,
          baseline: goal.baseline,
          targetCriteria: goal.targetCriteria,
          currentValue: currentMastery,
          currentProgress: goal.currentProgress,
          progressPercent: Math.round(progressPct),
          trend,
          status: goal.status,
        };
      });

      return {
        learnerId,
        goals: goalProgress,
        totalGoals: goals.length,
        activeGoals: goals.filter((g) => g.status === "active").length,
        brainStateVersion: brainRows[0]?.version || 0,
      };
    },
  );

  app.get(
    "/api/family/iep/:learnerId/report",
    { schema: getIepByLearnerIdReportSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (decision 3, workstream G): the IEP progress report is decided
      // on IEP_GOALS_READ (goal text, goal progress and its session evidence —
      // the same data GET /progress serves). Its clinical parts are tiered:
      // the IEP profile rides on IEP_PROFILE_READ, and the functioning level
      // plus the brain's accommodations / functioning-level profile ride on
      // CLINICAL_PROFILE_READ. A grant without those scopes still gets the
      // report with those fields empty (same keys, null / [] / {}), never more
      // than its grant covers.
      const tiers = await authorizeLearnerReadTiers(db, claims, learnerId, IEP_GOALS_READ, {
        iepProfile: IEP_PROFILE_READ,
        clinical: CLINICAL_PROFILE_READ,
      });
      if (!tiers.allow) return sendLearnerReadDenied(reply, tiers.decision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, tiers.decision.via);
      if (planDenial) return reply.code(403).send(planDenial);
      const can = tiers.extras;

      const learnerRows = await runScoped(db, claims, (tx) =>
        tx
          .select({
            id: learners.id,
            name: learners.name,
            gradeLevel: learners.gradeLevel,
            functioningLevel: learners.functioningLevel,
            dateOfBirth: learners.dateOfBirth,
          })
          .from(learners)
          .where(eq(learners.id, learnerId)),
      );
      if (learnerRows.length === 0) return reply.code(404).send({ error: "Learner not found" });
      const learner = learnerRows[0];

      const canonical = await canonicalFamilyIep(db, claims, learnerId, can.iepProfile ? "report-with-profile" : "report");
      if (canonical) {
        const released = canonical.report;
        if (!released) return reply.code(404).send({ error: "No progress report has been released", code: "no_released_report" });
        return { ...released, title: `IEP Progress Report — ${learner.name}`,
          learner: { name: learner.name, gradeLevel: learner.gradeLevel, functioningLevel: can.clinical ? learner.functioningLevel : null, dateOfBirth: learner.dateOfBirth },
          iepProfile: canonical.profile, summary: { totalGoals: released.goals.length, metGoals: released.goals.filter(g => g.status === "mastered").length,
            activeGoals: null, averageProgress: null } };
      }
      const goals = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
      const profile = await db
        .select()
        .from(iepProfiles)
        .where(eq(iepProfiles.learnerId, learnerId));
      const brainRows = await db
        .select()
        .from(brainStates)
        .where(eq(brainStates.learnerId, learnerId));
      const sessions = await db
        .select()
        .from(lessonSessions)
        .where(eq(lessonSessions.learnerId, learnerId))
        .orderBy(desc(lessonSessions.startedAt));
      const tSessions = await db
        .select()
        .from(tutorSessions)
        .where(eq(tutorSessions.learnerId, learnerId))
        .orderBy(desc(tutorSessions.startedAt));

      const masteryMap = extractBrainMastery(
        brainRows[0] as { masteryLevels: unknown } | undefined,
      );

      const sessionsBySubject: Record<
        string,
        { count: number; completed: number; totalXp: number; latestDate: string | null }
      > = {};
      for (const s of sessions) {
        const subj = s.subject;
        if (!sessionsBySubject[subj])
          sessionsBySubject[subj] = { count: 0, completed: 0, totalXp: 0, latestDate: null };
        sessionsBySubject[subj].count++;
        if (s.status === "COMPLETED") sessionsBySubject[subj].completed++;
        sessionsBySubject[subj].totalXp += s.xpEarned || 0;
        const dt = s.completedAt?.toISOString() || s.startedAt?.toISOString() || null;
        if (
          dt &&
          (!sessionsBySubject[subj].latestDate || dt > sessionsBySubject[subj].latestDate!)
        ) {
          sessionsBySubject[subj].latestDate = dt;
        }
      }
      for (const ts of tSessions) {
        const subj = ts.tutorName || ts.tutorSku;
        if (!sessionsBySubject[subj])
          sessionsBySubject[subj] = { count: 0, completed: 0, totalXp: 0, latestDate: null };
        sessionsBySubject[subj].count++;
        if (ts.completedAt) sessionsBySubject[subj].completed++;
        sessionsBySubject[subj].totalXp += ts.xpEarned || 0;
      }

      const goalSections = goals.map((goal) => {
        const domain = goal.domain || "";
        const currentMastery = masteryMap[domain] || 0;
        const baselineVal = parseFloat(goal.baseline || "0") || 0;
        const targetVal = parseFloat(goal.targetCriteria || "100") || 100;
        const range = targetVal - baselineVal;
        const progressPct =
          range > 0
            ? Math.min(100, Math.max(0, ((currentMastery - baselineVal) / range) * 100))
            : 0;

        const domainSessions = sessionsBySubject[domain] || {
          count: 0,
          completed: 0,
          totalXp: 0,
          latestDate: null,
        };

        const evidenceParts: string[] = [];
        evidenceParts.push(
          `Current Brain mastery in ${domain || "this area"}: ${currentMastery}%.`,
        );
        evidenceParts.push(
          `Baseline: ${goal.baseline || "N/A"}, Target: ${goal.targetCriteria || "N/A"}.`,
        );
        if (domainSessions.count > 0) {
          evidenceParts.push(
            `${domainSessions.completed} of ${domainSessions.count} sessions completed, earning ${domainSessions.totalXp} XP.`,
          );
          if (domainSessions.latestDate) {
            evidenceParts.push(
              `Most recent session: ${new Date(domainSessions.latestDate).toLocaleDateString()}.`,
            );
          }
        } else {
          evidenceParts.push("No lesson sessions recorded in this domain yet.");
        }

        return {
          goalText: goal.goalText,
          domain: goal.domain,
          baseline: goal.baseline,
          target: goal.targetCriteria,
          currentMastery,
          progressPercent: Math.round(progressPct),
          status: goal.status,
          evidence: evidenceParts.join(" "),
          sessionEvidence: {
            sessionCount: domainSessions.count,
            completedSessions: domainSessions.completed,
            totalXp: domainSessions.totalXp,
            lastSessionDate: domainSessions.latestDate,
          },
        };
      });

      const totalSessions = sessions.length + tSessions.length;
      const completedSessions =
        sessions.filter((s) => s.status === "COMPLETED").length +
        tSessions.filter((ts) => ts.completedAt).length;

      const report = {
        title: `IEP Progress Report — ${learner.name}`,
        generatedAt: new Date().toISOString(),
        learner: {
          name: learner.name,
          gradeLevel: learner.gradeLevel,
          functioningLevel: can.clinical ? learner.functioningLevel : null,
          dateOfBirth: learner.dateOfBirth,
        },
        iepProfile: can.iepProfile ? profile[0] || null : null,
        brainSummary: {
          version: brainRows[0]?.version || 0,
          activeAccommodations: can.clinical ? brainRows[0]?.activeAccommodations || [] : [],
          functioningLevelProfile: can.clinical ? brainRows[0]?.functioningLevelProfile || {} : {},
          masteryLevels: masteryMap,
        },
        sessionSummary: {
          totalSessions,
          completedSessions,
          totalXp: sessions.reduce((sum, s) => sum + (s.xpEarned || 0), 0),
        },
        goals: goalSections,
        summary: {
          totalGoals: goals.length,
          activeGoals: goals.filter((g) => g.status === "active").length,
          metGoals: goals.filter((g) => g.status === "met").length,
          averageProgress:
            goalSections.length > 0
              ? Math.round(
                  goalSections.reduce((sum, g) => sum + g.progressPercent, 0) / goalSections.length,
                )
              : 0,
        },
      };

      return report;
    },
  );

  // ── DAPE (Adapted Physical Education) ────────────────────────────────────
  // Returns the learner's active DAPE profile: motor goals from the IEP
  // grouped by skill category, plus the catalogue of categories Vigor's
  // DAPE track exposes. No DAPE goals → empty `categories` so the UI can
  // hide the track gracefully.
  app.get(
    "/api/family/iep/:learnerId/dape/profile",
    { schema: getIepByLearnerIdDapeProfileSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (decision 3, workstream G): the DAPE profile is the learner's
      // motor IEP goals grouped by category — IEP_GOALS_READ. The policy's
      // self path keeps the learner's own read (the Vigor lesson start screen
      // decides whether to show the DAPE track entry point).
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, IEP_GOALS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, readDecision.via);
      if (planDenial) return reply.code(403).send(planDenial);

      const canonical = await canonicalFamilyIep(db, claims, learnerId);
      const goals = canonical?.goals ?? await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
      const motorGoals = goals.filter(isDapeGoal);

      const byCategory: Record<
        string,
        { label: string; goalIds: string[]; goals: typeof motorGoals }
      > = {};
      for (const g of motorGoals) {
        for (const cat of categoriseDapeGoal(g.goalText, g.domain)) {
          const key = cat as string;
          if (!byCategory[key])
            byCategory[key] = { label: DAPE_CATEGORY_LABELS[cat], goalIds: [], goals: [] };
          byCategory[key].goalIds.push(g.id);
          byCategory[key].goals.push(g);
        }
      }

      return {
        learnerId,
        hasActiveTrack: motorGoals.length > 0,
        totalMotorGoals: motorGoals.length,
        categories: Object.entries(byCategory).map(([id, v]) => ({
          id,
          label: v.label,
          goalCount: v.goalIds.length,
          sampleGoals: v.goals.slice(0, 3).map((g) => ({ id: g.id, text: g.goalText })),
        })),
        catalogue: Object.entries(DAPE_CATEGORY_LABELS).map(([id, label]) => ({ id, label })),
      };
    },
  );

  // Generate a single DAPE activity for the learner. Picks from the curated
  // library, filtered by category (optional) and adapted to functioning level.
  app.get(
    "/api/family/iep/:learnerId/dape/activity",
    { schema: getIepByLearnerIdDapeActivitySchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (decision 3, workstream G): the activity is picked from the
      // learner's motor IEP goals (IEP_GOALS_READ) AND adapted to — and
      // returns — the learner's functioning level, a clinical field
      // (CLINICAL_PROFILE_READ). Both must resolve: a goals-only grant is
      // denied `policy.denied_sensitivity` rather than handed the level. A
      // LEARNER still reads only their own activity (the policy's self path).
      const tiers = await authorizeLearnerReadTiers(db, claims, learnerId, IEP_GOALS_READ, {
        clinical: CLINICAL_PROFILE_READ,
      });
      if (!tiers.allow) return sendLearnerReadDenied(reply, tiers.decision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, tiers.decision.via);
      if (planDenial) return reply.code(403).send(planDenial);
      if (!tiers.extras.clinical) {
        return sendLearnerReadDenied(reply, { allow: false, reason: "policy.denied_sensitivity" });
      }

      const canonical = await canonicalFamilyIep(db, claims, learnerId);
      const q = request.query as { category?: string };
      const learnerRows = await runScoped(db, claims, (tx) =>
        tx
          .select({ id: learners.id, functioningLevel: learners.functioningLevel })
          .from(learners)
          .where(eq(learners.id, learnerId)),
      );
      if (learnerRows.length === 0) return reply.code(404).send({ error: "Learner not found" });
      const level = (learnerRows[0].functioningLevel || "STANDARD") as DapeFunctioningTier;

      // Pick category: explicit query > first DAPE-relevant goal > "locomotor".
      let category: DapeCategory = "locomotor";
      if (q.category && DAPE_CATEGORY_LABELS[q.category as DapeCategory]) {
        category = q.category as DapeCategory;
      } else {
        const goals = canonical?.goals ?? await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
        const motor = goals.filter(isDapeGoal);
        if (motor.length > 0) {
          const cats = categoriseDapeGoal(motor[0].goalText, motor[0].domain);
          if (cats[0]) category = cats[0];
        }
      }

      const activity = pickActivity(category, level);
      if (!activity) return reply.code(404).send({ error: "No activity available" });
      return { learnerId, level, category, activity };
    },
  );

  // Motor Progress aggregate for the parent/therapist report. Per-category
  // tally of goal counts, average mastery, and trend (improving/stable/
  // declining) using the same brain-mastery extraction as /progress.
  app.get(
    "/api/family/iep/:learnerId/dape/progress",
    { schema: getIepByLearnerIdDapeProgressSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (decision 3, workstream G): motor-goal progress — the same goal
      // progress over brain mastery GET /progress serves, so IEP_GOALS_READ.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, IEP_GOALS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      const planDenial = await familyIepAccessDenial(db, claims, learnerId, readDecision.via);
      if (planDenial) return reply.code(403).send(planDenial);

      const canonical = await canonicalFamilyIep(db, claims, learnerId);
      if (canonical) {
        const motor = canonical.goals.filter(isDapeGoal);
        const counts = new Map<DapeCategory, number>();
        for (const goal of motor) for (const cat of categoriseDapeGoal(goal.goalText, goal.domain)) counts.set(cat, (counts.get(cat) ?? 0) + 1);
        return { learnerId, totalMotorGoals: motor.length, averageMastery: null, brainStateVersion: null,
          categories: [...counts].map(([id, count]) => ({ id, label: DAPE_CATEGORY_LABELS[id], goalCount: count, averageMastery: null, trend: null })) };
      }
      const goals = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
      const motorGoals = goals.filter(isDapeGoal);
      const brainRows = await db
        .select()
        .from(brainStates)
        .where(eq(brainStates.learnerId, learnerId));
      const masteryMap = extractBrainMastery(
        brainRows[0] as { masteryLevels: unknown } | undefined,
      );

      const byCat: Record<
        string,
        { label: string; goals: number; masterySum: number; trendUp: number; trendDown: number }
      > = {};

      for (const g of motorGoals) {
        const cats = categoriseDapeGoal(g.goalText, g.domain);
        const dom = (g.domain || "motor").toLowerCase();
        const mastery = masteryMap[dom] ?? masteryMap["motor"] ?? 0;
        const prev = g.currentProgress ?? 0;
        const trendUp = mastery > prev ? 1 : 0;
        const trendDown = mastery < prev && prev > 0 ? 1 : 0;
        for (const cat of cats) {
          const key = cat as string;
          if (!byCat[key])
            byCat[key] = {
              label: DAPE_CATEGORY_LABELS[cat],
              goals: 0,
              masterySum: 0,
              trendUp: 0,
              trendDown: 0,
            };
          byCat[key].goals++;
          byCat[key].masterySum += mastery;
          byCat[key].trendUp += trendUp;
          byCat[key].trendDown += trendDown;
        }
      }

      const categories = Object.entries(byCat).map(([id, v]) => {
        const avg = v.goals > 0 ? Math.round(v.masterySum / v.goals) : 0;
        let trend: "improving" | "stable" | "declining" = "stable";
        if (v.trendUp > v.trendDown) trend = "improving";
        else if (v.trendDown > v.trendUp) trend = "declining";
        return { id, label: v.label, goalCount: v.goals, averageMastery: avg, trend };
      });

      return {
        learnerId,
        totalMotorGoals: motorGoals.length,
        averageMastery:
          categories.length > 0
            ? Math.round(categories.reduce((s, c) => s + c.averageMastery, 0) / categories.length)
            : 0,
        categories,
        brainStateVersion: brainRows[0]?.version || 0,
      };
    },
  );
}
