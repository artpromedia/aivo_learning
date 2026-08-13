import { FastifyInstance } from "fastify";
import { eq, and, inArray, desc } from "drizzle-orm";
import { learnerTherapists, learnerTeachers, learners, brainStates, iepGoals, therapyGoals, therapySessions } from "@aivo/db";
import { authenticateRequest, verifyParentOwnership } from "../auth.js";
import { getTherapistNotesDueCountSchema, getTherapistTodaySchema } from "./schemas.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { normalizeMasteryPct } from "../lib/mastery.js";
import { assertLegacyIepWritesAllowed, IepCanonicalCutoverError } from "../lib/iep-cutover.js";

function level(pct: number): "new" | "building" | "on_grade" | "advanced" {
  if (pct >= 85) return "advanced";
  if (pct >= 70) return "on_grade";
  if (pct >= 40) return "building";
  return "new";
}
function masteryAvg(levels: Record<string, Record<string, number> | number>): number {
  let total = 0;
  let n = 0;
  // Leaves may be 0..1 floats (brain-svc / mastery-svc writers) or 0..100 pcts
  // (completion rollup / seeds) — normalize each before averaging.
  for (const v of Object.values(levels ?? {})) {
    if (typeof v === "number") { total += normalizeMasteryPct(v); n += 1; }
    else if (v && typeof v === "object") for (const x of Object.values(v)) if (typeof x === "number") { total += normalizeMasteryPct(x); n += 1; }
  }
  return n ? Math.round(total / n) : 0;
}
const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
const initials = (name: string) => (name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();

/** Composite therapist caseload + KPIs (M4/Phase-2): the therapist's ACCEPTED learner_therapists,
 * joined with mastery (brain_states) + IEP (iep_goals) into RosterStudent[] / Kpi[]. */
export async function registerTherapistRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  function startOfToday(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const fmtTime = (d: Date) => {
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  };

  async function caseload(therapistSub: string) {
    const links = await db
      .select({ learnerId: learnerTherapists.learnerId })
      .from(learnerTherapists)
      .where(and(eq(learnerTherapists.therapistUserId, therapistSub), eq(learnerTherapists.status, "ACCEPTED")));
    const out = [];
    for (const { learnerId } of links) {
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) continue;
      const [brain] = await db.select({ masteryLevels: brainStates.masteryLevels }).from(brainStates).where(eq(brainStates.learnerId, learnerId)).limit(1);
      const goals = await db.select({ id: iepGoals.id }).from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
      // Real per-learner session facts (was: hardcoded "Recently"/"Today 9:00"
      // for every learner) — the latest session and the therapy focus domain.
      const [lastTherapy] = await db
        .select({ sessionDate: therapySessions.sessionDate })
        .from(therapySessions)
        .where(eq(therapySessions.learnerId, learnerId))
        .orderBy(desc(therapySessions.sessionDate))
        .limit(1);
      const [latestGoal] = await db
        .select({ domain: therapyGoals.domain })
        .from(therapyGoals)
        .where(eq(therapyGoals.learnerId, learnerId))
        .orderBy(desc(therapyGoals.createdAt))
        .limit(1);
      const pct = masteryAvg((brain?.masteryLevels ?? {}) as Record<string, Record<string, number> | number>);
      const name = (learner.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
      const lastAt = lastTherapy?.sessionDate ? new Date(lastTherapy.sessionDate) : null;
      const todaySession = lastAt && lastAt >= startOfToday() ? lastAt : null;
      out.push({
        id: learner.id, name, initials: initials(name), avatarColor: COLORS[name.length % COLORS.length],
        focus: latestGoal?.domain || "Therapy", hasIep: goals.length > 0, masteryPct: pct, masteryLevel: level(pct),
        lastActive: lastAt ? lastAt.toISOString().slice(0, 10) : "—",
        lastActiveAt: lastAt ? lastAt.toISOString() : null,
        goalsCount: goals.length,
        ...(todaySession ? { nextSession: `Today ${fmtTime(todaySession)}`, time: fmtTime(todaySession) } : {}),
      });
    }
    return out;
  }

  app.get("/api/family/therapist/caseload", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    return caseload(claims.sub);
  });

  // Today's REAL sessions across the caseload (drives the therapist home
  // "today" panel — previously the whole caseload was presented as having a
  // 9:00 session every day).
  app.get("/api/family/therapist/today", { schema: getTherapistTodaySchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const c = await caseload(claims.sub);
    return c.filter((s) => Boolean(s.time));
  });

  app.get("/api/family/therapist/kpis", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const c = await caseload(claims.sub);
    const goals = c.reduce((a, s) => a + (s.goalsCount ?? 0), 0);
    const ids = c.map((s) => s.id);
    let sessionsToday = 0;
    let sessions30d = 0;
    if (ids.length) {
      const since = new Date(Date.now() - 30 * 86_400_000);
      const rows = await db
        .select({ sessionDate: therapySessions.sessionDate })
        .from(therapySessions)
        .where(inArray(therapySessions.learnerId, ids));
      const today = startOfToday();
      for (const r of rows) {
        const at = r.sessionDate instanceof Date ? r.sessionDate : new Date(r.sessionDate as unknown as string);
        if (at >= today) sessionsToday += 1;
        if (at >= since) sessions30d += 1;
      }
    }
    return [
      { label: "Caseload", value: String(c.length) },
      { label: "Active goals", value: String(goals) },
      { label: "Sessions today", value: String(sessionsToday) },
      { label: "Sessions (30d)", value: String(sessions30d) },
    ];
  });

  async function caseloadIds(therapistSub: string): Promise<string[]> {
    const links = await db.select({ learnerId: learnerTherapists.learnerId }).from(learnerTherapists).where(and(eq(learnerTherapists.therapistUserId, therapistSub), eq(learnerTherapists.status, "ACCEPTED")));
    return links.map((l) => l.learnerId);
  }

  // Therapy goals for a learner → frontend IEPGoal[] (listTherapyGoals).
  app.get("/api/family/therapist/goals/:learnerId", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    const ids = await caseloadIds(claims.sub);
    if (!ids.includes(learnerId) && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Access denied" });
    }
    const goalWhere = claims.role === "PLATFORM_ADMIN"
      ? eq(therapyGoals.learnerId, learnerId)
      : and(eq(therapyGoals.learnerId, learnerId), eq(therapyGoals.tenantId, claims.tenantId));
    const rows = await db.select().from(therapyGoals).where(goalWhere).orderBy(desc(therapyGoals.createdAt));
    return rows.map((g) => ({
      id: g.id, learnerId, title: g.goalText, description: g.goalText, area: "Therapy",
      progressPct: 0, sessionsDone: 0, sessionsTotal: 0, nextReview: "",
      evidenceCount: { sessions: 0, docs: 0, media: 0 },
      status: g.status === "completed" ? "completed" : "on_track",
    }));
  });

  // Therapy sessions across the caseload → frontend Session[] (listTherapySessions).
  app.get("/api/family/therapist/sessions", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const ids = await caseloadIds(claims.sub);
    if (ids.length === 0) return [];
    const rows = await db.select().from(therapySessions).where(inArray(therapySessions.learnerId, ids)).orderBy(desc(therapySessions.sessionDate)).limit(30);
    return rows.map((s) => {
      const start = s.sessionDate instanceof Date ? s.sessionDate : new Date(s.sessionDate as unknown as string);
      return { id: s.id, learnerId: s.learnerId, title: "Therapy session", kind: "therapy", provider: "SLP", startsAt: start.toISOString(), endsAt: new Date(start.getTime() + 45 * 60_000).toISOString(), focus: "Speech & Language" };
    });
  });

  /**
   * Count of completed sessions still missing their note.
   *
   * "Due" is a fact the database already holds, not a judgement: a session
   * whose `sessionDate` has passed and whose `notes` column is null or blank.
   * Nothing here infers lateness from a schedule or a policy the services do
   * not encode.
   *
   * The nav registry has declared `notes.due` on the therapist's Notes
   * destination all along with no endpoint behind it, so the badge stayed
   * dark rather than showing an obligation derived on the device.
   */
  app.get("/api/family/therapist/notes-due-count", { schema: getTherapistNotesDueCountSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const ids = await caseloadIds(claims.sub);
    if (ids.length === 0) return { count: 0 };
    const rows = await db
      .select({ sessionDate: therapySessions.sessionDate, notes: therapySessions.notes })
      .from(therapySessions)
      .where(inArray(therapySessions.learnerId, ids));
    const now = Date.now();
    const count = rows.filter((r) => {
      const at = r.sessionDate instanceof Date ? r.sessionDate : new Date(r.sessionDate as unknown as string);
      if (!Number.isFinite(at.getTime()) || at.getTime() > now) return false; // not held yet
      return !r.notes || r.notes.trim().length === 0;
    }).length;
    return { count };
  });

  // Therapist reports across the caseload → frontend Report[] (listTherapistReports).
  // Only learners with at least one REAL session get a summary, stamped with
  // that session's date (was: a fabricated list-index date for every learner).
  app.get("/api/family/therapist/reports", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const ids = await caseloadIds(claims.sub);
    const out = [];
    for (const learnerId of ids) {
      const [last] = await db
        .select({ sessionDate: therapySessions.sessionDate })
        .from(therapySessions)
        .where(eq(therapySessions.learnerId, learnerId))
        .orderBy(desc(therapySessions.sessionDate))
        .limit(1);
      if (!last?.sessionDate) continue;
      const at = last.sessionDate instanceof Date ? last.sessionDate : new Date(last.sessionDate as unknown as string);
      out.push({ id: `rpt-therapy-${learnerId}`, learnerId, title: "Therapy Session Summary", type: "therapy", generatedAt: at.toISOString() });
    }
    return out;
  });

  // Write: a teacher/therapist contributes a goal to a learner's IEP (contributeToIep).
  app.post("/api/family/iep/:learnerId/contribute", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };

    // FIRST LINE (docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7):
    // once this tenant has cut over, the legacy iep_goals writer below is
    // retired in favor of authoring through the canonical iep-svc — before
    // any authorization check or insert runs.
    try {
      await assertLegacyIepWritesAllowed(claims.tenantId, "POST /api/iep/observations");
    } catch (err) {
      if (err instanceof IepCanonicalCutoverError) {
        return reply.status(410).send({
          error: "iep-legacy-write-retired",
          canonical: err.canonical,
          detail: "This tenant has cut over to the canonical IEP service.",
        });
      }
      throw err;
    }

    // Caller must be the learner's parent, an ACCEPTED teacher, or an ACCEPTED
    // therapist on the care team. PLATFORM_ADMIN bypasses for support flows.
    if (claims.role !== "PLATFORM_ADMIN") {
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      let isOnTeam = isParent;
      if (!isOnTeam) {
        const [teacherLink] = await db
          .select({ id: learnerTeachers.id })
          .from(learnerTeachers)
          .where(
            and(
              eq(learnerTeachers.learnerId, learnerId),
              eq(learnerTeachers.teacherUserId, claims.sub),
              eq(learnerTeachers.status, "ACCEPTED"),
            ),
          )
          .limit(1);
        isOnTeam = !!teacherLink;
      }
      if (!isOnTeam) {
        const [therapistLink] = await db
          .select({ id: learnerTherapists.id })
          .from(learnerTherapists)
          .where(
            and(
              eq(learnerTherapists.learnerId, learnerId),
              eq(learnerTherapists.therapistUserId, claims.sub),
              eq(learnerTherapists.status, "ACCEPTED"),
            ),
          )
          .limit(1);
        isOnTeam = !!therapistLink;
      }
      if (!isOnTeam) {
        return reply.code(403).send({ error: "Access denied" });
      }
    }

    const body = (request.body ?? {}) as { goalText?: string; domain?: string };
    const [goal] = await db
      .insert(iepGoals)
      .values({
        learnerId,
        goalText: body.goalText ?? "Care-team contribution: continue current supports",
        domain: body.domain ?? "Therapy",
        status: "active",
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "IEP_GOAL_CONTRIBUTED",
      tenantId: claims.tenantId || null,
      learnerId,
      resourceId: goal?.id ?? null,
      actor: { userId: claims.sub, role: claims.role },
      details: { domain: body.domain ?? "Therapy", contributorRole: claims.role },
    });

    return { contributed: true };
  });
}
