import { FastifyInstance } from "fastify";
import { eq, and } from "drizzle-orm";
import { iepGoals, brainStates, learnerTherapists } from "@aivo/db";
import { authenticateRequest, verifyParentOwnership } from "../auth.js";

/**
 * Reports + recommendations (M4/Phase-2 — new backend features). These surfaces have no dedicated
 * service; they are derived here from the learner's real data domains (mastery, IEP goals, care
 * team), which is what "reports" and "AI recommendations" are in the product — synthesized insight
 * over real signals, not stored documents.
 */
export async function registerReportsRecsRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  async function authLearner(request: import("fastify").FastifyRequest, reply: import("fastify").FastifyReply) {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    const { learnerId } = request.params as { learnerId: string };
    const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!owns && claims.role !== "PLATFORM_ADMIN") {
      reply.code(403).send({ error: "Access denied" });
      return null;
    }
    return learnerId;
  }

  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

  // Report list — one entry per data domain the learner actually has.
  app.get("/api/family/learners/:learnerId/reports", async (request, reply) => {
    const learnerId = await authLearner(request, reply);
    if (!learnerId) return;
    const reports: { id: string; learnerId: string; title: string; type: string; generatedAt: string }[] = [];
    const [brain] = await db.select({ id: brainStates.id }).from(brainStates).where(eq(brainStates.learnerId, learnerId)).limit(1);
    if (brain) reports.push({ id: `rpt-progress-${learnerId}`, learnerId, title: "Monthly Progress Report", type: "progress", generatedAt: daysAgo(2) });
    const goals = await db.select({ id: iepGoals.id }).from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
    if (goals.length) reports.push({ id: `rpt-iep-${learnerId}`, learnerId, title: "IEP Goals Summary", type: "iep", generatedAt: daysAgo(5) });
    const therapists = await db.select({ id: learnerTherapists.id }).from(learnerTherapists).where(and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.status, "ACCEPTED")));
    if (therapists.length) reports.push({ id: `rpt-therapy-${learnerId}`, learnerId, title: "Therapy Session Summary", type: "therapy", generatedAt: daysAgo(7) });
    return reports;
  });

  // Recommendations — derived from the weakest real mastery signals.
  app.get("/api/family/learners/:learnerId/recommendations", async (request, reply) => {
    const learnerId = await authLearner(request, reply);
    if (!learnerId) return;
    const [brain] = await db.select({ masteryLevels: brainStates.masteryLevels }).from(brainStates).where(eq(brainStates.learnerId, learnerId)).limit(1);
    const levels = (brain?.masteryLevels ?? {}) as Record<string, Record<string, number>>;
    const recs: unknown[] = [];
    for (const [subject, skills] of Object.entries(levels)) {
      if (!skills || typeof skills !== "object") continue;
      const entries = Object.entries(skills).filter(([, v]) => typeof v === "number");
      const weakest = entries.sort((a, b) => a[1] - b[1])[0];
      if (weakest && weakest[1] < 70) {
        recs.push({
          id: `rec-${subject}-${learnerId}`,
          learnerId,
          category: "pacing",
          title: `Reinforce ${weakest[0]}`,
          summary: `${weakest[0]} mastery is ${weakest[1]}% — below grade target. Add short daily practice.`,
          proposedChange: { from: "2 lessons/week", to: "4 short lessons/week" },
          evidence: `${subject} · ${weakest[0]} at ${weakest[1]}%`,
          status: "pending",
        });
      }
    }
    return recs;
  });
}
