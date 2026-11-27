import { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { eq, and, desc, gte, lt, sql } from "drizzle-orm";
import { recordSubmissionInsertVersion, nextSubmissionVersion, recordSubmissionVersion } from "@aivo/db";
import { iepGoals, brainStates, learnerTherapists, lessonSessions, learnerMilestones, learners, learnerStreaks, parentAssessments, learnerCaregivers, supportTickets, users, webCalendarEvents } from "@aivo/db";
import { normalizeRelationshipStatus } from "@aivo/billing-entitlements";
import { authenticateRequest, isUuid, runScoped, verifyParentOwnership } from "../auth.js";
import { resolveGuardianSeat } from "../lib/policy.js";
import {
  ACTIVITY_READ,
  CLINICAL_PROFILE_READ,
  IEP_GOALS_READ,
  INTAKE_ASSESSMENT_READ,
  LEARNER_DETAIL_READ,
  REPORTS_READ,
  SESSIONS_READ,
  THERAPY_SUMMARY_READ,
  authorizeLearnerReadTiers,
  sendLearnerReadDenied,
  type LearnerReadPolicy,
} from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { gradeBandLabel, isGradeSource } from "../lib/grade-display.js";
import { parseSessionPage } from "../lib/session-page.js";
import {
  getLearnersByLearnerIdReportsSchema,
  postLearnersByLearnerIdReportsRequestSchema,
  getLearnersByLearnerIdSessionsSchema,
  getLearnersByLearnerIdDetailSchema,
  getLearnersByLearnerIdCalendarSchema,
  getLearnersByLearnerIdAssessmentSchema,
  patchLearnersByLearnerIdAssessmentSectionSchema,
  getLearnersByLearnerIdActivitySchema,
} from "./schemas.js";
import { rosterIepSummaries } from "../lib/roster-iep.js";
import { canonicalFamilyIep } from "../lib/canonical-family-iep.js";
import { familyIepAccessDenial } from "../lib/parent-iep-reports.js";

const SKU_TO_TUTOR: Record<string, string> = { ADDON_TUTOR_MATH: "nova", ADDON_TUTOR_ELA: "sage", ADDON_TUTOR_SCIENCE: "spark" };
const SUBJECT_NORM: Record<string, string> = { Mathematics: "math", "English Language Arts": "ela", "Reading & Writing": "ela", Science: "science" };
const ACTIVITY_KIND: Record<string, string> = { lesson: "lesson", mastery: "mastery", streak: "streak", iep: "iep", message: "message", tutor: "tutor" };

/**
 * Reports (M4/Phase-2 — new backend features). This surface has no dedicated service; it is
 * derived here from the learner's real data domains (mastery, IEP goals, care team), which is what
 * "reports" are in the product — synthesized insight over real signals, not stored documents.
 *
 * Recommendations are NOT derived here. They are durable brain_recommendations rows served by
 * routes/recommendations.ts (GET /api/family/recommendations/:learnerId + the parent-only respond
 * route). The former GET /api/family/learners/:learnerId/recommendations minted `rec-<subject>-
 * <learnerId>` ids with a hard-coded "pacing" change out of brain_states.masteryLevels — nothing a
 * parent could respond to — and was removed (2026-09 red-team remediation).
 */
/**
 * D2: a `month` query value as a UTC month window, or null when it is not a
 * real `YYYY-MM` month. `start` is the first instant of the month, `end` the
 * first instant of the next (exclusive).
 */
export function parseUtcMonth(value: unknown): { key: string; start: Date; end: Date } | null {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const monthIndex = Number(value.slice(5, 7)) - 1;
  return { key: value, start: new Date(Date.UTC(year, monthIndex, 1)), end: new Date(Date.UTC(year, monthIndex + 1, 1)) };
}

export async function registerReportsRecsRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  // READ-scoped variant (audit A01 / C01): a learner read is authorized per
  // ACTION through the canonical resolver — parent-owner, learner self,
  // PLATFORM_ADMIN, an ACCEPTED teacher link (academic surfaces), an active
  // district caseload, or a caregiver/therapist grant that actually CARRIES
  // the declared action key, is not expired/revoked/suspended and holds any
  // sensitive category the payload needs. `extras` are additional policies
  // that gate the parts of the payload that must not ride along on the base
  // read (functioning level, IEP/therapy existence). Used ONLY on read
  // endpoints — mutations keep the stricter parent-only authLearner.
  async function authLearnerRead<K extends string>(
    request: import("fastify").FastifyRequest,
    reply: import("fastify").FastifyReply,
    policy: LearnerReadPolicy,
    extras: Record<K, LearnerReadPolicy>,
  ): Promise<{ learnerId: string; claims: NonNullable<Awaited<ReturnType<typeof authenticateRequest>>>; via: string; can: Record<K, boolean> } | null> {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    const { learnerId } = request.params as { learnerId: string };
    const tiers = await authorizeLearnerReadTiers(db, claims, learnerId, policy, extras);
    if (!tiers.allow) {
      sendLearnerReadDenied(reply, tiers.decision);
      return null;
    }
    return { learnerId, claims, via: tiers.decision.via, can: tiers.extras };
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
  //
  // Minimum payload per action (C01): the progress entry is what
  // `*.reports.view` covers. The "IEP goals summary" entry discloses that an
  // IEP exists and the "Therapy collaboration summary" entry that a therapist
  // is on the team — each is projected ONLY when the caller also resolves the
  // corresponding policy (IEP goals / clinical), never as a side effect of an
  // ordinary academic read.
  app.get("/api/family/learners/:learnerId/reports", { schema: getLearnersByLearnerIdReportsSchema }, async (request, reply) => {
    const read = await authLearnerRead(request, reply, REPORTS_READ, { iep: IEP_GOALS_READ, therapy: THERAPY_SUMMARY_READ });
    if (!read) return;
    const { learnerId } = read;
    // The IEP entry is projected only when the caller may read IEP goals AND
    // the learner's family plan includes parent IEP access. A family plan
    // without it gets the progress entry alone; the IEP entry is left out,
    // not errored, because the list itself is an ordinary progress read.
    const can = {
      ...read.can,
      iep: read.can.iep && (await familyIepAccessDenial(db, read.claims, learnerId, read.via)) === null,
    };
    const asIso = (d: Date | null | undefined) => (d instanceof Date ? d.toISOString() : new Date().toISOString());
    const reports: Array<{
      id: string;
      learnerId: string;
      title: string;
      type: string;
      generatedAt: string;
      sourceAsOf: string;
      derivedLive: true;
      datasetVersion: string;
      summary: string;
      currentSummary?: string;
      supportSummary?: string;
      domainLines: string[];
    }> = [];
    // The relationship policy authorizes this learner. Their workspace can
    // differ from the caregiver's own tenant, which cannot read their brain.
    const [workspace] = await runScoped(db, read.claims, (tx) =>
      tx.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)).limit(1),
    );
    if (!workspace) return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
    const [brain] = await runScoped(db, { ...read.claims, tenantId: workspace.tenantId }, (tx) =>
      tx
        .select({
          id: brainStates.id,
          updatedAt: brainStates.updatedAt,
          masteryLevels: brainStates.masteryLevels,
        })
        .from(brainStates)
        .innerJoin(learners, and(eq(learners.id, brainStates.learnerId), eq(learners.tenantId, brainStates.tenantId)))
        .where(and(eq(learners.id, learnerId), sql`exists (
          select 1 from discovery_brain_gate(${learners.tenantId}, ${learners.id}) g
          where not g.managed or (g.active_revision_id is not null and g.brain_id = ${brainStates.id})
        )`))
        .orderBy(desc(brainStates.version), desc(brainStates.updatedAt), desc(brainStates.id))
        .limit(1),
    );
    if (brain) {
      const asOf = asIso(brain.updatedAt);
      const rawMastery =
        brain.masteryLevels && typeof brain.masteryLevels === "object"
          ? (brain.masteryLevels as Record<string, unknown>)
          : {};
      const domainLines: string[] = [];
      let totalSum = 0;
      let totalCount = 0;
      for (const [domainKey, entry] of Object.entries(rawMastery)) {
        if (typeof entry === "number" && Number.isFinite(entry)) {
          const pct = entry <= 1 ? Math.round(entry * 100) : Math.round(entry);
          totalSum += pct;
          totalCount += 1;
          domainLines.push(`${domainKey}: ${pct}% observed mastery`);
        } else if (entry && typeof entry === "object") {
          const vals = Object.values(entry as Record<string, unknown>).filter(
            (v): v is number => typeof v === "number" && Number.isFinite(v),
          );
          if (vals.length > 0) {
            const pcts = vals.map((v) => (v <= 1 ? Math.round(v * 100) : Math.round(v)));
            const mean = Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
            totalSum += pcts.reduce((a, b) => a + b, 0);
            totalCount += pcts.length;
            domainLines.push(`${domainKey}: ${mean}% across ${pcts.length} skill(s)`);
          }
        }
      }
      const recentSessions = await db
        .select({
          status: lessonSessions.status,
          subject: lessonSessions.subject,
          completedAt: lessonSessions.completedAt,
        })
        .from(lessonSessions)
        .where(eq(lessonSessions.learnerId, learnerId))
        .orderBy(desc(lessonSessions.startedAt))
        .limit(10);
      const completedCount = recentSessions.filter((s) => s.status === "COMPLETED").length;
      const currentSummary =
        totalCount > 0
          ? `Current observed mastery: ${Math.round(totalSum / totalCount)}% across ${totalCount} tracked skill reading(s).`
          : "No scored mastery observations recorded yet.";
      const supportSummary =
        recentSessions.length > 0
          ? `Recent activity: ${completedCount} completed of ${recentSessions.length} recent session(s).`
          : "No recent lesson sessions recorded yet.";
      reports.push({
        id: `rpt-progress-${learnerId}`,
        learnerId,
        title: "Progress report",
        type: "progress",
        generatedAt: asOf,
        sourceAsOf: asOf,
        derivedLive: true,
        datasetVersion: `family-progress.v2:${asOf}`,
        summary: currentSummary,
        currentSummary,
        supportSummary,
        domainLines:
          domainLines.length > 0 ? domainLines : ["No domain mastery readings recorded yet."],
      });
    }
    const canonical = can.iep ? await canonicalFamilyIep(db, read.claims, learnerId) : null;
    const goals = canonical?.goals ?? (can.iep
      ? await db
          .select({
            id: iepGoals.id,
            domain: iepGoals.domain,
            goalText: iepGoals.goalText,
            currentProgress: iepGoals.currentProgress,
            status: iepGoals.status,
            updatedAt: iepGoals.updatedAt,
          })
          .from(iepGoals)
          .where(eq(iepGoals.learnerId, learnerId))
      : []);
    if (goals.length) {
      const newest = goals.reduce<Date | null>(
        (acc, g) => (g.updatedAt && (!acc || g.updatedAt > acc) ? g.updatedAt : acc),
        canonical?.goalProgressReleasedAt ?? null,
      );
      const asOf = asIso(newest);
      const domainLines = goals.map((g) => {
        const domainPrefix = g.domain ? `[${g.domain}] ` : "";
        const progressLabel =
          typeof g.currentProgress === "number" && Number.isFinite(g.currentProgress)
            ? `${Math.round(g.currentProgress)}%`
            : "progressStatus" in g && typeof g.progressStatus === "string"
              ? g.progressStatus.replaceAll("_", " ")
              : "progress unrecorded";
        return `${domainPrefix}${g.goalText ?? "Goal"} — ${progressLabel}${g.status ? ` (${g.status})` : ""}`;
      });
      reports.push({
        id: `rpt-iep-${learnerId}`,
        learnerId,
        title: "IEP goals summary",
        type: "iep",
        generatedAt: asOf,
        sourceAsOf: asOf,
        derivedLive: true,
        datasetVersion: `${canonical ? "family-iep.canonical.v1" : "family-iep.v2"}:${asOf}`,
        summary: `${goals.length} active/recorded IEP goal(s) on file.`,
        currentSummary: `Data as of ${asOf}.`,
        domainLines,
      });
    }
    const therapists = can.therapy
      ? await db
          .select({
            id: learnerTherapists.id,
            specialty: learnerTherapists.specialty,
            acceptedAt: learnerTherapists.acceptedAt,
            updatedAt: learnerTherapists.updatedAt,
          })
          .from(learnerTherapists)
          .where(and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.status, "ACCEPTED")))
      : [];
    if (therapists.length) {
      const newest = therapists.reduce<Date | null>((acc, t) => {
        const candidate = t.updatedAt ?? t.acceptedAt;
        return candidate && (!acc || candidate > acc) ? candidate : acc;
      }, null);
      const asOf = asIso(newest);
      const specialties = Array.from(
        new Set(therapists.map((t) => t.specialty).filter((s): s is string => Boolean(s))),
      );
      reports.push({
        id: `rpt-therapy-${learnerId}`,
        learnerId,
        title: "Therapy collaboration summary",
        type: "therapy",
        generatedAt: asOf,
        sourceAsOf: asOf,
        derivedLive: true,
        datasetVersion: `family-therapy.v2:${asOf}`,
        summary: `${therapists.length} active therapy collaboration relationship(s).`,
        supportSummary:
          specialties.length > 0
            ? `Active disciplines: ${specialties.join(", ")}.`
            : "Active therapist relationship verified.",
        domainLines: therapists.map(
          (t, idx) => `Provider #${idx + 1}: ${t.specialty ?? "Therapy specialist"} (active)`,
        ),
      });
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
      return reply.code(403).send({ error: "Access denied", code: "parent_owner_required" });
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

  // Sessions — the learner's lesson sessions, shaped as the calendar/session list.
  //
  // Cursor paging (lib/session-page.ts): optional `limit` (1..51, default 20)
  // and the `before` + `beforeId` pair naming the oldest row the client holds.
  // No parameters → the 20 most recent, exactly as before paging existed. The
  // read decision runs FIRST and unchanged, so a refused caller is refused the
  // same way whatever it sends; the cursor only ever narrows the learner-scoped
  // WHERE clause, it can never reach another learner's rows.
  app.get("/api/family/learners/:learnerId/sessions", { schema: getLearnersByLearnerIdSessionsSchema }, async (request, reply) => {
    const read = await authLearnerRead(request, reply, SESSIONS_READ, {});
    if (!read) return;
    const { learnerId } = read;
    const page = parseSessionPage(request.query);
    if (!page.ok) return reply.code(400).send({ error: page.code, code: page.code, message: page.message });
    // Total order at the millisecond precision the client echoes back:
    // (date_trunc(ms, started_at) desc, id desc). "Strictly older than the
    // cursor" is the row comparison on that same key, which an index on
    // (learner_id, date_trunc('milliseconds', started_at) desc, id desc)
    // serves as an index condition. The learner predicate always stays.
    const startedMs = sql`date_trunc('milliseconds', ${lessonSessions.startedAt})`;
    const olderThanCursor = page.cursor
      ? sql`(${startedMs}, ${lessonSessions.id}) < (${page.cursor.before.toISOString()}::timestamp, ${page.cursor.beforeId}::uuid)`
      : undefined;
    const rows = await db
      .select()
      .from(lessonSessions)
      .where(and(eq(lessonSessions.learnerId, learnerId), olderThanCursor))
      .orderBy(sql`${startedMs} desc`, desc(lessonSessions.id))
      .limit(page.limit);
    return rows.map((r) => {
      const started = r.startedAt instanceof Date ? r.startedAt : new Date(r.startedAt as unknown as string);
      // endsAt is the RECORDED completion or null. Every completion path in
      // learning-svc (sessions complete, lesson-shell complete, manual
      // therapy log) stamps completed_at; a row without it never finished
      // (started / content-ready / in-progress / abandoned), so its end is
      // unknown — not a fabricated start + 30 minutes. Clients render a null
      // end as the start time alone (web formatTimeRange, GL-F05).
      const ended = r.completedAt == null ? null : r.completedAt instanceof Date ? r.completedAt : new Date(r.completedAt as unknown as string);
      return {
        id: r.id, learnerId, title: `${r.subject} session`, kind: "ai_lesson",
        tutorId: SKU_TO_TUTOR[r.tutorSku] ?? "nova", startsAt: started.toISOString(), endsAt: ended ? ended.toISOString() : null,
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

  //
  // Minimum payload per action (C01): the base record (id, name, age, grade
  // band, status, streak, guardian ids) is what a profile/dashboard action
  // covers. `functioningLevel` is support metadata (clinical policy) and
  // `hasIep` discloses IEP existence (IEP-goals policy): each is projected
  // only when that policy resolves for the caller and is otherwise ABSENT —
  // never a placeholder value that would misstate the learner's support
  // needs or IEP status. The web/mobile presentation resolvers treat an absent
  // level as "unknown → safe" (apps/web learner-dto UNKNOWN_LEVEL_FALLBACK,
  // apps/mobile presentationResolutionCore.usableLevel).
  app.get("/api/family/learners/:learnerId/detail", { schema: getLearnersByLearnerIdDetailSchema }, async (request, reply) => {
    const read = await authLearnerRead(request, reply, LEARNER_DETAIL_READ, {
      functioningLevel: CLINICAL_PROFILE_READ,
      hasIep: IEP_GOALS_READ,
    });
    if (!read) return;
    const { learnerId, claims, via, can } = read;
    // Explicit projection (not select()): the detail read must not break when
    // the deployed schema is ahead of the DB's applied migrations. Scoped to
    // the caller's tenant + user id so the read also works on the RLS-enforced
    // app_runtime role (learners_tenant_isolation / learners_collaboration_read);
    // an authorized reader whom RLS still cannot show the row gets the SAME
    // denial body as an unauthorized one — no existence clue.
    const [lr] = await runScoped(db, claims, (tx) =>
      tx
        .select({
          id: learners.id,
          tenantId: learners.tenantId,
          name: learners.name,
          dateOfBirth: learners.dateOfBirth,
          gradeLevel: learners.gradeLevel,
          gradeSource: learners.gradeSource,
          functioningLevel: learners.functioningLevel,
          parentId: learners.parentId,
        })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1),
    );
    if (!lr) {
      // Platform staff hold full authority, so a plain 404 discloses nothing
      // to them that authorization did not already grant. Everyone else gets
      // the uniform denial body.
      if (via === "platform_admin") return reply.code(404).send({ error: "Not found" });
      return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
    }
    const iep = can.hasIep ? await rosterIepSummaries(db, [lr]) : null;
    const [streak] = await db.select().from(learnerStreaks).where(eq(learnerStreaks.learnerId, learnerId)).limit(1);
    const name = (lr.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
    const [firstName, ...rest] = name.split(/\s+/);
    const age = lr.dateOfBirth ? Math.max(0, Math.floor((Date.now() - new Date(lr.dateOfBirth).getTime()) / (365.25 * 86_400_000))) : 0;
    return {
      id: lr.id, firstName: firstName || name, lastName: rest.join(" "), age,
      gradeBand: gradeBandLabel(lr.gradeLevel),
      // D11 (additive): the stored grade and how it was chosen, the two
      // placement fields the web adapter (apps/web lib/api/wire/family.ts
      // placementFields) already reads. gradeLevel is ABSENT when none is
      // stored (the wire type is a string); gradeSource is null when unknown
      // (written before 0382, or a value outside the known set).
      ...(lr.gradeLevel && lr.gradeLevel.trim() ? { gradeLevel: lr.gradeLevel.trim() } : {}),
      gradeSource: isGradeSource(lr.gradeSource) ? lr.gradeSource : null,
      ...(can.functioningLevel
        ? { functioningLevel: FUNCTIONING_LEVEL_NUM[lr.functioningLevel ?? "STANDARD"] ?? 1 }
        : {}),
      status: "active", streakDays: streak?.currentStreak ?? 0,
      ...(iep ? { hasIep: iep.get(learnerId)?.hasIep ?? false } : {}),
      guardianIds: lr.parentId ? [lr.parentId] : [],
    };
  });

  // Calendar — the learner's sessions as calendar events (Session + colour),
  // MERGED with the caller's parent-created events (POST /api/family/calendar
  // persists those into web_calendar_events, owner-scoped) so created events
  // come back on reload instead of disappearing.
  const CALENDAR_MONTH_BOUND = 500;
  const CALENDAR_KIND_COLOR: Record<string, string> = {
    ai_lesson: "#7C3AED", therapy: "#C2410C", meeting: "#0EA5E9", assessment: "#D97706",
  };
  app.get("/api/family/learners/:learnerId/calendar", { schema: getLearnersByLearnerIdCalendarSchema }, async (request, reply) => {
    // READ (decision 3, workstream G): the session half of the calendar is
    // the same lesson_sessions data GET /sessions serves, so it is decided on
    // the same SESSIONS_READ policy: a caregiver/therapist grant carrying a
    // schedule or progress key reads it; revoked / suspended / expired grants
    // and grants without the key get the typed policy denial.
    // D2 (owner accepted the recommended default on 2026-11-15): an optional
    // `month=YYYY-MM` (UTC) answers that month's sessions, newest first, up to
    // CALENDAR_MONTH_BOUND, as `{ month, events, truncated }` — `truncated`
    // says the month held more. Without it the route answers exactly as
    // before: the newest 20 sessions as a bare array, so an old client is
    // unaffected. A malformed month is a 400 (after the read decision).
    const read = await authLearnerRead(request, reply, SESSIONS_READ, {});
    if (!read) return;
    const { learnerId, claims } = read;
    const monthQuery = (request.query as { month?: unknown } | undefined)?.month;
    const month = monthQuery === undefined ? null : parseUtcMonth(monthQuery);
    if (monthQuery !== undefined && !month) {
      return reply.code(400).send({ error: "month must be YYYY-MM", code: "invalid_month" });
    }
    const fetched = month
      ? await db
          .select()
          .from(lessonSessions)
          .where(and(eq(lessonSessions.learnerId, learnerId), gte(lessonSessions.startedAt, month.start), lt(lessonSessions.startedAt, month.end)))
          .orderBy(desc(lessonSessions.startedAt))
          .limit(CALENDAR_MONTH_BOUND + 1)
      : await db.select().from(lessonSessions).where(eq(lessonSessions.learnerId, learnerId)).orderBy(desc(lessonSessions.startedAt)).limit(20);
    const truncated = month ? fetched.length > CALENDAR_MONTH_BOUND : false;
    const rows = month ? fetched.slice(0, CALENDAR_MONTH_BOUND) : fetched;
    const sessionEvents = rows.map((r) => {
      const started = r.startedAt instanceof Date ? r.startedAt : new Date(r.startedAt as unknown as string);
      // Same rule as GET /sessions (D2): the RECORDED completion, or null for
      // a session that never completed (its end is unknown), never a
      // fabricated start + 30 minutes. Every client of this route renders a
      // null end as the start time alone (web formatTimeRange; native
      // ParentCalendar `time()`), and both already did on the previous
      // release, so no opt-in is needed.
      const ended = r.completedAt == null ? null : r.completedAt instanceof Date ? r.completedAt : new Date(r.completedAt as unknown as string);
      return {
        id: r.id, learnerId, title: `${r.subject} session`, kind: "ai_lesson",
        tutorId: SKU_TO_TUTOR[r.tutorSku] ?? "nova", startsAt: started.toISOString(), endsAt: ended ? ended.toISOString() : null,
        focus: SUBJECT_NORM[r.subject] ?? r.subject.toLowerCase(), color: "#6366f1",
      };
    });
    // Parent-created events: rows this caller owns (teacher_user_id holds the
    // owning user id; see family-calendar-tutors.ts). Scoped to the CALLER and
    // never widened by the read decision: a caregiver sees the events they
    // created, not the parent's. `data` is {title,date,kind};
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
    if (!month) return [...sessionEvents, ...createdEvents];
    const inMonth = createdEvents.filter((e) => e.startsAt.slice(0, 7) === month.key);
    return { month: month.key, events: [...sessionEvents, ...inMonth], truncated };
  });

  // Parent intake questionnaire (getOrCreateParentAssessment) — backed by parent_assessments.responses.
  //
  // READ (decision 3, workstream G): the questionnaire carries reported
  // diagnoses and regulation needs, so it is decided on INTAKE_ASSESSMENT_READ:
  // a grant must carry an assessments key AND the clinical category; an
  // academic or view-only caregiver grant is denied `policy.denied_sensitivity`.
  // Answering it stays parent-only (PATCH below).
  app.get("/api/family/learners/:learnerId/assessment", { schema: getLearnersByLearnerIdAssessmentSchema }, async (request, reply) => {
    const read = await authLearnerRead(request, reply, INTAKE_ASSESSMENT_READ, {});
    if (!read) return;
    const { learnerId } = read;
    const [row] = await db.select().from(parentAssessments).where(eq(parentAssessments.learnerId, learnerId)).orderBy(desc(parentAssessments.completedAt), desc(parentAssessments.createdAt)).limit(1);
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
    // Parent write authority = the canonical relationship set: the owner
    // (learners.parent_id) or an ACCEPTED co-parent seat / guardian grant
    // (resolveGuardianSeat, same helper the guardianship ledger resolves).
    // A same-tenant parent with no seat is denied; tombstoned rows deny too.
    const isParent = (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId))
      || (await resolveGuardianSeat(db, claims, learnerId)).allow;
    if (!isParent && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Access denied", code: "parent_owner_required" });
    }
    const data = (request.body ?? {}) as Record<string, unknown>;
    // Each submitter owns ONE row: the lookup is scoped to claims.sub so a
    // co-parent can only ever write THEIR OWN submission — never the other
    // parent's row.
    const [existing] = await db
      .select()
      .from(parentAssessments)
      .where(and(eq(parentAssessments.learnerId, learnerId), eq(parentAssessments.submittedBy, claims.sub)))
      .limit(1);
    const prev = { ...((existing?.responses ?? {}) as Record<string, unknown>) };
    const completed = new Set<string>(((prev.__completedSections as string[]) ?? []));
    completed.add(sectionId);
    for (const [k, v] of Object.entries(data)) prev[`${sectionId}.${k}`] = v;
    prev.__completedSections = [...completed];
    if (existing) {
      // Touched fields = the section keys whose value actually changed vs
      // the previous responses, plus __completedSections when it grew.
      const before = (existing.responses ?? {}) as Record<string, unknown>;
      // __-prefixed keys are internal bookkeeping (__completedSections),
      // never reviewer-visible touched fields.
      const touched = Object.keys(prev).filter((k) => !k.startsWith("__") && JSON.stringify(prev[k]) !== JSON.stringify(before[k]));
      await db.transaction(async (tx) => {
        const version = await nextSubmissionVersion(tx, "parent_assessment", "parent_assessments", existing.id);
        const [u] = await tx.update(parentAssessments).set({ responses: prev }).where(eq(parentAssessments.id, existing.id)).returning();
        await recordSubmissionVersion(tx, {
          tenantId: existing.tenantId,
          learnerId,
          sourceKind: "parent_assessment",
          sourceId: existing.id,
          submittedBy: u.submittedBy,
          version,
          snapshot: u as unknown as Record<string, unknown>,
          touchedFields: touched,
        });
      });
    } else {
      await db.transaction(async (tx) => {
        const [u] = await tx.insert(parentAssessments).values({ tenantId: claims.tenantId, learnerId, submittedBy: claims.sub, responses: prev } as never).returning();
        await recordSubmissionInsertVersion(tx, {
          tenantId: claims.tenantId,
          learnerId,
          sourceKind: "parent_assessment",
          sourceId: (u as { id: string }).id,
          submittedBy: claims.sub,
          snapshot: u as unknown as Record<string, unknown>,
          touchedFields: Object.keys(prev).filter((k) => !k.startsWith("__")),
        });
      });
    }
    return { saved: true };
  });

  /**
   * What the invite page may show for a stored invitation status. Only a
   * PENDING row whose time has not passed is open. Everything that was neither
   * accepted nor declined used to read as "pending", so a revoked, cancelled
   * or expired invitation opened with an Accept button.
   */
  const invitePreviewStatus = (
    stored: string,
    expiresAt: Date | null,
  ): "pending" | "accepted" | "declined" | "expired" | "revoked" => {
    switch (normalizeRelationshipStatus(stored)) {
      case "PENDING":
        // Not yet swept, but the link's time has passed (the accept refuses it).
        return expiresAt && expiresAt <= new Date() ? "expired" : "pending";
      case "ACCEPTED":
      case "ACTIVE":
      case "SUSPENDED":
        return "accepted";
      case "DECLINED":
        return "declined";
      case "EXPIRED":
        return "expired";
      default:
        // CANCELLED, REVOKED, REMOVED: withdrawn by the inviter.
        return "revoked";
    }
  };

  // Invite by token (getInvite) — the invite link's token is the caregiver-invite id.
  // Any other token shape (an access-invitation single-use token, an identity
  // invite, garbage) is "not one of these": answer 404 like an unknown id. The
  // `id` column is a uuid, so comparing a non-uuid string used to reach the
  // driver as 22P02 and surface as a 500 on every /accept-invite page load.
  app.get("/api/family/collaboration/invite/:token", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { token } = request.params as { token: string };
    if (!isUuid(token)) return reply.code(404).send({ error: "Invite not found" });
    const [inv] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, token)).limit(1);
    if (!inv) return reply.code(404).send({ error: "Invite not found" });
    const [lr] = await db.select({ name: learners.name }).from(learners).where(eq(learners.id, inv.learnerId)).limit(1);
    return {
      id: inv.id, learnerId: inv.learnerId, learnerName: (lr?.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim(),
      inviterName: "Parent", inviterRole: "parent", inviteeEmail: inv.caregiverEmail, role: "caregiver",
      permissions: (inv.permissions as string[]) ?? [], status: invitePreviewStatus(inv.status, inv.expiresAt),
      sentAt: (inv.invitedAt instanceof Date ? inv.invitedAt : new Date()).toISOString(),
      // The row's own expiry; "" when it has none (a legacy invite without a
      // TTL). This used to be 14 days from now whatever the row said.
      expiresAt: inv.expiresAt instanceof Date ? inv.expiresAt.toISOString() : "",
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

    if (!isUuid(token)) return reply.code(404).send({ error: "Invite not found" });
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
  // Minimum payload per action (C01): IEP-kind milestones disclose IEP
  // existence and are projected only for callers holding the IEP-goals policy.
  app.get("/api/family/learners/:learnerId/activity", { schema: getLearnersByLearnerIdActivitySchema }, async (request, reply) => {
    const read = await authLearnerRead(request, reply, ACTIVITY_READ, { iep: IEP_GOALS_READ });
    if (!read) return;
    const { learnerId } = read;
    // IEP milestones follow the same two conditions as the reports list.
    const can = {
      ...read.can,
      iep: read.can.iep && (await familyIepAccessDenial(db, read.claims, learnerId, read.via)) === null,
    };
    const rows = await db.select().from(learnerMilestones).where(eq(learnerMilestones.learnerId, learnerId)).orderBy(desc(learnerMilestones.createdAt)).limit(20);
    return rows.filter((m) => can.iep || (ACTIVITY_KIND[m.type] ?? "lesson") !== "iep").map((m) => ({
      id: m.id, learnerId,
      kind: ACTIVITY_KIND[m.type] ?? "lesson",
      text: m.title,
      occurredAt: (m.createdAt instanceof Date ? m.createdAt : new Date(m.createdAt as unknown as string)).toISOString(),
    }));
  });
}
