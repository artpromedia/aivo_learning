import { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { eq, and, desc, gte } from "drizzle-orm";
import { iepGoals, brainStates, learnerTherapists, lessonSessions, learnerMilestones, learners, learnerStreaks, parentAssessments, learnerCaregivers, supportTickets, users, webCalendarEvents } from "@aivo/db";
import { authenticateRequest, verifyLearnerAccess, verifyParentOwnership } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { gradeBandLabel } from "../lib/grade-display.js";
import {
  getLearnersByLearnerIdReportsSchema,
  postLearnersByLearnerIdReportsRequestSchema,
  getLearnersByLearnerIdRecommendationsSchema,
  getLearnersByLearnerIdSessionsSchema,
  getLearnersByLearnerIdDetailSchema,
  getLearnersByLearnerIdCalendarSchema,
  getLearnersByLearnerIdAssessmentSchema,
  patchLearnersByLearnerIdAssessmentSectionSchema,
  getLearnersByLearnerIdActivitySchema,
} from "./schemas.js";

const SKU_TO_TUTOR: Record<string, string> = { ADDON_TUTOR_MATH: "nova", ADDON_TUTOR_ELA: "sage", ADDON_TUTOR_SCIENCE: "spark" };
const SUBJECT_NORM: Record<string, string> = { Mathematics: "math", "English Language Arts": "ela", "Reading & Writing": "ela", Science: "science" };
const ACTIVITY_KIND: Record<string, string> = { lesson: "lesson", mastery: "mastery", streak: "streak", iep: "iep", message: "message", tutor: "tutor" };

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

  // READ-scoped variant: parent-owner OR any ACCEPTED care-team / access-grant
  // relationship (caregiver / teacher / therapist) may view. Used ONLY on
  // read endpoints — mutations keep the stricter parent-only authLearner.
  async function authLearnerRead(request: import("fastify").FastifyRequest, reply: import("fastify").FastifyReply) {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    const { learnerId } = request.params as { learnerId: string };
    if (!(await verifyLearnerAccess(db, claims, learnerId))) {
      reply.code(403).send({ error: "Access denied" });
      return null;
    }
    return learnerId;
  }

  // SEC (F-45): caregiver-invite hardening. Mirrors the hashed single-use token
  // flow used by learner-team.ts / access-grants.ts. The invite token is a raw
  // secret emailed to the invitee; only its SHA-256 hash is stored. An accepter
  // must either present that token OR authenticate as the exact invited email —
  // authenticating with ANY valid JWT and self-binding by row id is an IDOR.
  const hashInviteToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");
  const normalizeEmail = (email: string) => email.trim().toLowerCase();

  // Report list — one entry per data domain the learner actually has. These
  // are LIVE, derived-on-view reports, so each entry's timestamp is the REAL
  // source-data as-of time (the newest underlying row), never a constructed
  // relative date (M05: a brand-new learner used to receive a "Monthly
  // Progress Report" backdated two days by arithmetic).
  app.get("/api/family/learners/:learnerId/reports", { schema: getLearnersByLearnerIdReportsSchema }, async (request, reply) => {
    const learnerId = await authLearnerRead(request, reply);
    if (!learnerId) return;
    const asIso = (d: Date | null | undefined) => (d instanceof Date ? d.toISOString() : new Date().toISOString());
    const reports: { id: string; learnerId: string; title: string; type: string; generatedAt: string; sourceAsOf: string; derivedLive: true }[] = [];
    const [brain] = await db
      .select({ id: brainStates.id, updatedAt: brainStates.updatedAt })
      .from(brainStates).where(eq(brainStates.learnerId, learnerId)).limit(1);
    if (brain) {
      const asOf = asIso(brain.updatedAt);
      reports.push({ id: `rpt-progress-${learnerId}`, learnerId, title: "Progress report", type: "progress", generatedAt: asOf, sourceAsOf: asOf, derivedLive: true });
    }
    const goals = await db.select({ id: iepGoals.id, updatedAt: iepGoals.updatedAt }).from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
    if (goals.length) {
      const newest = goals.reduce<Date | null>((acc, g) => (g.updatedAt && (!acc || g.updatedAt > acc) ? g.updatedAt : acc), null);
      const asOf = asIso(newest);
      reports.push({ id: `rpt-iep-${learnerId}`, learnerId, title: "IEP goals summary", type: "iep", generatedAt: asOf, sourceAsOf: asOf, derivedLive: true });
    }
    const therapists = await db
      .select({ id: learnerTherapists.id, acceptedAt: learnerTherapists.acceptedAt, updatedAt: learnerTherapists.updatedAt })
      .from(learnerTherapists)
      .where(and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.status, "ACCEPTED")));
    if (therapists.length) {
      const newest = therapists.reduce<Date | null>((acc, t) => {
        const candidate = t.updatedAt ?? t.acceptedAt;
        return candidate && (!acc || candidate > acc) ? candidate : acc;
      }, null);
      const asOf = asIso(newest);
      reports.push({ id: `rpt-therapy-${learnerId}`, learnerId, title: "Therapy collaboration summary", type: "therapy", generatedAt: asOf, sourceAsOf: asOf, derivedLive: true });
    }
    return reports;
  });

  // "Request custom report" — a human-team ask ("our team can tailor a report
  // to your needs"), not an automated report run. It must NOT go to
  // reports-svc: that catalog is admin analytics only (school/district/
  // platform scopes), so a parent posting there gets 403 "No reporting
  // scope". It opens a support ticket in the platform-admin case console —
  // the queue the team actually works — and repeat clicks within a day reuse
  // the still-open ticket instead of stacking duplicates.
  app.post("/api/family/learners/:learnerId/reports/request", { schema: postLearnersByLearnerIdReportsRequestSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!owns && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Access denied" });
    }

    const body = (request.body ?? {}) as { type?: string; note?: string };
    const type = (body.type || "custom").slice(0, 64);
    const note = (body.note || "").slice(0, 2000);

    const [learner] = await db
      .select({ id: learners.id, name: learners.name, tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learner) return reply.code(404).send({ error: "Learner not found" });

    const subject = `Custom report request — ${learner.name}`;
    const dayAgo = new Date(Date.now() - 86_400_000);
    const [existing] = await db
      .select({ id: supportTickets.id })
      .from(supportTickets)
      .where(
        and(
          eq(supportTickets.userId, claims.sub),
          eq(supportTickets.subject, subject),
          eq(supportTickets.status, "open"),
          gte(supportTickets.createdAt, dayAgo),
        ),
      )
      .limit(1);
    if (existing) {
      return reply.code(201).send({ requested: true, ticketId: existing.id, deduped: true });
    }

    const [ticket] = await db
      .insert(supportTickets)
      .values({
        tenantId: claims.tenantId ?? learner.tenantId ?? null,
        userId: claims.sub,
        subject,
        body: [`learner:${learnerId}`, `type:${type}`, note ? `note:${note}` : ""].filter(Boolean).join("\n"),
      } as any)
      .returning({ id: supportTickets.id });

    await emitFamilyAudit({
      db,
      request,
      eventType: "CUSTOM_REPORT_REQUESTED",
      tenantId: claims.tenantId ?? learner.tenantId ?? null,
      learnerId,
      resourceId: ticket.id,
      details: { type },
      actor: { userId: claims.sub, role: claims.role ?? null },
    });

    return reply.code(201).send({ requested: true, ticketId: ticket.id });
  });

  // Recommendations — derived from the weakest real mastery signals.
  app.get("/api/family/learners/:learnerId/recommendations", { schema: getLearnersByLearnerIdRecommendationsSchema }, async (request, reply) => {
    const learnerId = await authLearnerRead(request, reply);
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

  // Sessions — the learner's lesson sessions, shaped as the calendar/session list.
  app.get("/api/family/learners/:learnerId/sessions", { schema: getLearnersByLearnerIdSessionsSchema }, async (request, reply) => {
    const learnerId = await authLearnerRead(request, reply);
    if (!learnerId) return;
    const rows = await db.select().from(lessonSessions).where(eq(lessonSessions.learnerId, learnerId)).orderBy(desc(lessonSessions.startedAt)).limit(20);
    return rows.map((r) => {
      const started = r.startedAt instanceof Date ? r.startedAt : new Date(r.startedAt as unknown as string);
      const ended = r.completedAt instanceof Date ? r.completedAt : new Date(started.getTime() + 30 * 60_000);
      return {
        id: r.id, learnerId, title: `${r.subject} session`, kind: "ai_lesson",
        tutorId: SKU_TO_TUTOR[r.tutorSku] ?? "nova", startsAt: started.toISOString(), endsAt: ended.toISOString(),
        focus: SUBJECT_NORM[r.subject] ?? r.subject.toLowerCase(),
      };
    });
  });

  // Learner detail → frontend Learner (getLearner).
  // Same STANDARD→1 … PRE_SYMBOLIC→5 mapping the web BFF DTO uses
  // (apps/web/src/server/services/family/learner-dto.ts) — the learner-home
  // density gates key off this number, so a hardcoded 1 would render every
  // learner at Standard density regardless of their stored profile.
  const FUNCTIONING_LEVEL_NUM: Record<string, number> = {
    STANDARD: 1,
    SUPPORTED: 2,
    LOW_VERBAL: 3,
    NON_VERBAL: 4,
    PRE_SYMBOLIC: 5,
  };

  app.get("/api/family/learners/:learnerId/detail", { schema: getLearnersByLearnerIdDetailSchema }, async (request, reply) => {
    const learnerId = await authLearnerRead(request, reply);
    if (!learnerId) return;
    // Explicit projection (not select()): the detail read must not break when
    // the deployed schema is ahead of the DB's applied migrations.
    const [lr] = await db
      .select({
        id: learners.id,
        name: learners.name,
        dateOfBirth: learners.dateOfBirth,
        gradeLevel: learners.gradeLevel,
        functioningLevel: learners.functioningLevel,
        parentId: learners.parentId,
      })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!lr) return reply.code(404).send({ error: "Not found" });
    const goals = await db.select({ id: iepGoals.id }).from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
    const [streak] = await db.select().from(learnerStreaks).where(eq(learnerStreaks.learnerId, learnerId)).limit(1);
    const name = (lr.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
    const [firstName, ...rest] = name.split(/\s+/);
    const age = lr.dateOfBirth ? Math.max(0, Math.floor((Date.now() - new Date(lr.dateOfBirth).getTime()) / (365.25 * 86_400_000))) : 0;
    return {
      id: lr.id, firstName: firstName || name, lastName: rest.join(" "), age,
      gradeBand: gradeBandLabel(lr.gradeLevel),
      functioningLevel: FUNCTIONING_LEVEL_NUM[lr.functioningLevel ?? "STANDARD"] ?? 1,
      status: "active", streakDays: streak?.currentStreak ?? 0, hasIep: goals.length > 0,
      guardianIds: lr.parentId ? [lr.parentId] : [],
    };
  });

  // Calendar — the learner's sessions as calendar events (Session + colour),
  // MERGED with the caller's parent-created events (POST /api/family/calendar
  // persists those into web_calendar_events, owner-scoped) so created events
  // come back on reload instead of disappearing.
  const CALENDAR_KIND_COLOR: Record<string, string> = {
    ai_lesson: "#7C3AED", therapy: "#C2410C", meeting: "#0EA5E9", assessment: "#D97706",
  };
  app.get("/api/family/learners/:learnerId/calendar", { schema: getLearnersByLearnerIdCalendarSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!(await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId)) && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Access denied" });
    }
    const rows = await db.select().from(lessonSessions).where(eq(lessonSessions.learnerId, learnerId)).orderBy(desc(lessonSessions.startedAt)).limit(20);
    const sessionEvents = rows.map((r) => {
      const started = r.startedAt instanceof Date ? r.startedAt : new Date(r.startedAt as unknown as string);
      const ended = r.completedAt instanceof Date ? r.completedAt : new Date(started.getTime() + 30 * 60_000);
      return {
        id: r.id, learnerId, title: `${r.subject} session`, kind: "ai_lesson",
        tutorId: SKU_TO_TUTOR[r.tutorSku] ?? "nova", startsAt: started.toISOString(), endsAt: ended.toISOString(),
        focus: SUBJECT_NORM[r.subject] ?? r.subject.toLowerCase(), color: "#6366f1",
      };
    });
    // Parent-created events: rows this caller owns (teacher_user_id holds the
    // owning user id; see family-calendar-tutors.ts). `data` is {title,date,kind};
    // the 09:00–10:00 UTC window mirrors the web client's optimistic append.
    const created = await db
      .select()
      .from(webCalendarEvents)
      .where(and(eq(webCalendarEvents.tenantId, claims.tenantId), eq(webCalendarEvents.teacherUserId, claims.sub)));
    const createdEvents = created.flatMap((row) => {
      const data = (row.data ?? {}) as { title?: string; date?: string; kind?: string };
      if (!data.title || typeof data.date !== "string") return [];
      const day = data.date.slice(0, 10);
      const starts = new Date(`${day}T09:00:00Z`);
      if (Number.isNaN(starts.getTime())) return [];
      const kind = data.kind && CALENDAR_KIND_COLOR[data.kind] ? data.kind : "meeting";
      return [{
        id: row.id, learnerId, title: data.title, kind,
        startsAt: starts.toISOString(), endsAt: new Date(`${day}T10:00:00Z`).toISOString(),
        color: CALENDAR_KIND_COLOR[kind],
      }];
    });
    return [...sessionEvents, ...createdEvents];
  });

  // Parent intake questionnaire (getOrCreateParentAssessment) — backed by parent_assessments.responses.
  app.get("/api/family/learners/:learnerId/assessment", { schema: getLearnersByLearnerIdAssessmentSchema }, async (request, reply) => {
    const learnerId = await authLearner(request, reply);
    if (!learnerId) return;
    const [row] = await db.select().from(parentAssessments).where(eq(parentAssessments.learnerId, learnerId)).limit(1);
    if (!row) return { learnerId, answers: {}, completedSections: [], submitted: false };
    const responses = { ...((row.responses ?? {}) as Record<string, unknown>) };
    const completedSections = (responses.__completedSections as string[]) ?? [];
    delete responses.__completedSections;
    return { learnerId, answers: responses, completedSections, submitted: row.completedAt != null };
  });

  // Save a section's answers (patchAssessmentSection) — upserts the row, merges answers, tracks sections.
  app.patch("/api/family/learners/:learnerId/assessment/:sectionId", { schema: patchLearnersByLearnerIdAssessmentSectionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId, sectionId } = request.params as { learnerId: string; sectionId: string };
    if (!(await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId)) && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Access denied" });
    }
    const data = (request.body ?? {}) as Record<string, unknown>;
    const [existing] = await db.select().from(parentAssessments).where(eq(parentAssessments.learnerId, learnerId)).limit(1);
    const prev = { ...((existing?.responses ?? {}) as Record<string, unknown>) };
    const completed = new Set<string>(((prev.__completedSections as string[]) ?? []));
    completed.add(sectionId);
    for (const [k, v] of Object.entries(data)) prev[`${sectionId}.${k}`] = v;
    prev.__completedSections = [...completed];
    if (existing) {
      await db.update(parentAssessments).set({ responses: prev }).where(eq(parentAssessments.id, existing.id));
    } else {
      await db.insert(parentAssessments).values({ tenantId: claims.tenantId, learnerId, submittedBy: claims.sub, responses: prev } as never);
    }
    return { saved: true };
  });

  // Invite by token (getInvite) — the invite link's token is the caregiver-invite id.
  app.get("/api/family/collaboration/invite/:token", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { token } = request.params as { token: string };
    const [inv] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, token)).limit(1);
    if (!inv) return reply.code(404).send({ error: "Invite not found" });
    const [lr] = await db.select({ name: learners.name }).from(learners).where(eq(learners.id, inv.learnerId)).limit(1);
    const status = inv.status === "ACCEPTED" ? "accepted" : inv.status === "DECLINED" ? "declined" : "pending";
    return {
      id: inv.id, learnerId: inv.learnerId, learnerName: (lr?.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim(),
      inviterName: "Parent", inviterRole: "parent", inviteeEmail: inv.caregiverEmail, role: "caregiver",
      permissions: (inv.permissions as string[]) ?? [], status,
      sentAt: (inv.invitedAt instanceof Date ? inv.invitedAt : new Date()).toISOString(),
      expiresAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    };
  });

  // Respond to invite by token (respondToInvite) — accept/decline the caregiver invite.
  //
  // SEC (F-45): the `:token` path param is the caregiver-invite ROW id (kept for
  // API stability with getInvite above). Authenticating with any valid JWT and
  // self-binding by that id is an IDOR — a stranger could claim someone else's
  // invite. We now REQUIRE that the authenticated caller is the invited party:
  //   1. a valid single-use token (SHA-256 matches the stored `token_hash`), OR
  //   2. the caller's verified email equals the invite's `caregiver_email`.
  // Accepting consumes the token (single-use) so the link cannot be replayed.
  app.post("/api/family/collaboration/invite/:token/respond", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { token } = request.params as { token: string };
    const body = (request.body ?? {}) as { accept?: boolean; token?: string };
    const accept = body.accept ?? false;

    const [inv] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, token)).limit(1);
    if (!inv) return reply.code(404).send({ error: "Invite not found" });

    // Only a pending invite can be responded to (idempotent guard against replay).
    if (inv.status !== "PENDING") {
      return reply.code(409).send({ error: `Invite already ${inv.status.toLowerCase()}` });
    }
    // Expired invites cannot be accepted.
    if (inv.expiresAt && inv.expiresAt < new Date()) {
      await db.update(learnerCaregivers)
        .set({ status: "EXPIRED", updatedAt: new Date() })
        .where(eq(learnerCaregivers.id, inv.id));
      return reply.code(410).send({ error: "Invite expired" });
    }

    // Authorize the responder as the invited party. Prefer the hashed single-use
    // token; fall back to an exact email match — but ONLY when the responder's
    // email is actually VERIFIED. Otherwise an attacker could self-register an
    // account with the invitee's email (unverified, no inbox access) and accept
    // the invite. The JWT email claim alone is not proof of email control.
    const presentedToken = typeof body.token === "string" ? body.token : null;
    const tokenMatches = !!(presentedToken && inv.tokenHash && inv.tokenHash === hashInviteToken(presentedToken));
    let emailMatches = false;
    if (!tokenMatches && claims.email && inv.caregiverEmail && normalizeEmail(claims.email) === normalizeEmail(inv.caregiverEmail)) {
      const [responder] = await db.select({ emailVerified: users.emailVerified }).from(users).where(eq(users.id, claims.sub)).limit(1);
      emailMatches = !!responder?.emailVerified;
    }
    if (!tokenMatches && !emailMatches) {
      return reply.code(403).send({ error: "This invite belongs to a different account", code: "policy.denied_wrong_recipient" });
    }

    await db.update(learnerCaregivers)
      .set({
        status: accept ? "ACCEPTED" : "DECLINED",
        acceptedAt: accept ? new Date() : null,
        caregiverUserId: accept ? claims.sub : null,
        // Single-use: consume the token so the link cannot be replayed.
        tokenHash: null,
        updatedAt: new Date(),
      })
      .where(eq(learnerCaregivers.id, inv.id));
    await emitFamilyAudit({
      db,
      request,
      eventType: "CAREGIVER_INVITE_RESPONDED",
      tenantId: inv.tenantId ?? claims.tenantId ?? null,
      learnerId: inv.learnerId,
      resourceId: inv.id,
      details: { accepted: accept, role: "caregiver" },
      actor: { userId: claims.sub, role: claims.role ?? null },
    });
    return { accepted: accept };
  });

  // Activity feed — the learner's milestones as activity events.
  app.get("/api/family/learners/:learnerId/activity", { schema: getLearnersByLearnerIdActivitySchema }, async (request, reply) => {
    const learnerId = await authLearnerRead(request, reply);
    if (!learnerId) return;
    const rows = await db.select().from(learnerMilestones).where(eq(learnerMilestones.learnerId, learnerId)).orderBy(desc(learnerMilestones.createdAt)).limit(20);
    return rows.map((m) => ({
      id: m.id, learnerId,
      kind: ACTIVITY_KIND[m.type] ?? "lesson",
      text: m.title,
      occurredAt: (m.createdAt instanceof Date ? m.createdAt : new Date(m.createdAt as unknown as string)).toISOString(),
    }));
  });
}
