/**
 * Parent → teacher curriculum requests (GEN-ED Curriculum Alignment,
 * ADR 0013 §2; design boards 1d/1e).
 *
 * Rides the canonical learner-team rails: an unconnected teacher gets the
 * standard relationship invitation (seat-checked, token-hygienic, durable
 * email) and the curriculum request stays INVISIBLE to them until that
 * invite is ACCEPTED; a connected teacher sees the request in their inbox
 * immediately. Accepting the curriculum request is a separate act from
 * accepting the relationship. Every transition appends to the request's
 * status_events, is audited, and is idempotent; requests expire (default
 * 30 days) and can be resent; cancellation prevents unpublished content
 * from ever becoming active.
 */
import { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  curriculumRequests,
  curriculumVersions,
  learnerTeachers,
  learners,
  parentNotifications,
  users,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyParentOwnership } from "../auth.js";
import { resolveTeacherLink } from "../lib/policy.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { checkInviteRateLimit } from "../lib/invite-rate-limit.js";
import { SeatLimitError, withSeatReservation } from "../lib/collaboration-seats.js";
import { sendTeamInviteEmail, TeamInviteEmailError, type TeamInviteEmailDelivery } from "./learner-team.js";
import { sendCurriculumUpdateEmail } from "../lib/curriculum-notify.js";
import {
  actOnCurriculumRequestSchema,
  cancelCurriculumRequestSchema,
  createCurriculumRequestSchema,
  listLearnerCurriculumRequestsSchema,
  listTeacherCurriculumRequestsSchema,
  resendCurriculumRequestSchema,
} from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

const OPEN_STATUSES = ["SENT", "DELIVERED", "ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW"] as const;
const DEFAULT_EXPIRY_DAYS = 30;
const INVITE_TTL_HOURS = 72;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function statusEvent(from: string | null, to: string, actorId: string) {
  return { at: new Date().toISOString(), from, to, actorId };
}

async function appendStatus(
  db: any,
  request: { id: string; status: string; statusEvents: unknown },
  to: string,
  actorId: string,
  extra: Record<string, unknown> = {},
) {
  const events = Array.isArray(request.statusEvents) ? request.statusEvents : [];
  await db
    .update(curriculumRequests)
    .set({
      status: to,
      statusEvents: [...events, statusEvent(request.status, to, actorId)],
      updatedAt: new Date(),
      ...extra,
    })
    .where(eq(curriculumRequests.id, request.id));
}

/** Lazily expire an overdue open request; returns the effective status. */
async function effectiveStatus(db: any, row: any, actorId: string): Promise<string> {
  const open = (OPEN_STATUSES as readonly string[]).includes(row.status);
  if (open && row.expiresAt && new Date(row.expiresAt).getTime() < Date.now()) {
    await appendStatus(db, row, "EXPIRED", actorId);
    return "EXPIRED";
  }
  return row.status;
}

function requestDto(row: any, status?: string) {
  return {
    id: row.id,
    learnerId: row.learnerId,
    subject: row.subject,
    gradeLevel: row.gradeLevel,
    courseName: row.courseName,
    academicYear: row.academicYear,
    term: row.term,
    message: row.message,
    status: status ?? row.status,
    declineReason: row.declineReason,
    teacherUserId: row.teacherUserId,
    teacherEmail: row.teacherEmail,
    inviteId: row.inviteId,
    expiresAt: row.expiresAt,
    linkedVersionId: row.linkedVersionId,
    statusEvents: Array.isArray(row.statusEvents) ? row.statusEvents : [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function notifyParentOfRequest(
  db: any,
  app: FastifyInstance,
  args: { parentId: string; learnerId: string; type: string; title: string },
) {
  if (!isUuid(args.parentId)) return;
  try {
    await db.insert(parentNotifications).values({
      parentId: args.parentId,
      learnerId: args.learnerId,
      type: args.type,
      title: args.title,
      actionUrl: `/parent/learners/${args.learnerId}/curriculum`,
      urgency: "normal",
    } as any);
  } catch (err: any) {
    familyRouteLog.logger.warn({ err: err?.message }, "curriculum request notification failed");
  }
}

export async function registerCurriculumRequestRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /**
   * Is the caller's teacher relationship to the learner LIVE by the canonical
   * decision (audit A01 / C01 fix round 3, F5)? `resolveTeacherLink` loads the
   * canonical grant rows first — a REVOKED / EXPIRED / SUSPENDED (or
   * time-expired) row tombstones the relationship — and only then honours an
   * ACCEPTED legacy learner_teachers row. Throws on a lookup failure so the
   * callers fail closed.
   */
  const liveTeacherRelationship = async (
    claims: { sub: string; tenantId: string },
    learnerId: string,
  ): Promise<boolean> => (await resolveTeacherLink(db, claims, learnerId)).allow;

  /** Parent creates (or idempotently reuses) a curriculum request. */
  app.post("/api/learners/:learnerId/curriculum-requests", { schema: createCurriculumRequestSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learner id" });
    const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!owns && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Only the learner's parent can request curriculum", code: "parent_owner_required" });
    }

    const body = (request.body ?? {}) as Record<string, any>;
    const subject = String(body.subject || "").trim().toLowerCase();
    if (!subject) return reply.code(400).send({ error: "subject is required" });
    const teacherUserId = isUuid(body.teacherUserId) ? String(body.teacherUserId) : null;
    const teacherEmail =
      !teacherUserId && typeof body.teacherEmail === "string"
        ? body.teacherEmail.trim().toLowerCase()
        : null;
    if (!teacherUserId && !teacherEmail) {
      return reply.code(400).send({ error: "teacherUserId or teacherEmail is required" });
    }

    const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
    if (!rl.ok) {
      return reply
        .code(429)
        .header("Retry-After", String(Math.ceil(rl.retryAfterMs / 1000)))
        .send({ error: `Invite rate limit exceeded (${rl.window}). Try again later.` });
    }

    // Duplicate open request for the same learner+subject+teacher → merge
    // (design: "already invited — resent instead"), never a second email.
    const dupes = await db
      .select()
      .from(curriculumRequests)
      .where(
        and(
          eq(curriculumRequests.learnerId, learnerId),
          eq(curriculumRequests.subject, subject),
          inArray(curriculumRequests.status, OPEN_STATUSES as unknown as string[]),
        ),
      );
    const dupe = dupes.find(
      (r: any) =>
        (teacherUserId && r.teacherUserId === teacherUserId) ||
        (teacherEmail && (r.teacherEmail === teacherEmail || !r.teacherEmail)),
    );
    if (dupe) {
      const status = await effectiveStatus(db, dupe, claims.sub);
      if ((OPEN_STATUSES as readonly string[]).includes(status)) {
        return reply.code(200).send({ request: requestDto(dupe, status), idempotent: true });
      }
    }

    const [learner] = await db
      .select({ id: learners.id, name: learners.name, tenantId: learners.tenantId, parentId: learners.parentId })
      .from(learners)
      .where(eq(learners.id, learnerId));
    if (!learner) return reply.code(404).send({ error: "Learner not found" });

    const expiresDays = Math.min(90, Math.max(7, Number(body.expiresInDays) || DEFAULT_EXPIRY_DAYS));
    const expiresAt = new Date(Date.now() + expiresDays * 24 * 3600 * 1000);

    let resolvedTeacherUserId: string | null = teacherUserId;
    let inviteId: string | null = null;
    let emailDelivery: TeamInviteEmailDelivery = {
      status: "pending",
    };

    if (teacherUserId) {
      // Existing-teacher path: the relationship must be LIVE by the canonical
      // teacher decision (C01 fix round 4, F5) — a revoked / expired /
      // suspended canonical teacher grant tombstones a stale ACCEPTED
      // learner_teachers row, and a pending or revoked legacy link never
      // receives curriculum requests. The legacy row (when it exists) is kept
      // as the request's `inviteId` attribution only.
      let live: Awaited<ReturnType<typeof resolveTeacherLink>>;
      try {
        live = await resolveTeacherLink(db, { sub: teacherUserId, tenantId: String(learner.tenantId) }, learnerId);
      } catch {
        return sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
      }
      const [rel] = await db
        .select({ id: learnerTeachers.id, status: learnerTeachers.status })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.learnerId, learnerId),
            eq(learnerTeachers.teacherUserId, teacherUserId),
          ),
        );
      if (!live.allow) {
        return reply
          .code(409)
          .send({ error: "That teacher is not an accepted member of this learner's team", code: live.reason });
      }
      inviteId = rel && rel.status === "ACCEPTED" ? rel.id : null;
      // The teacher is already on the team: no invitation email is sent, and
      // the response no longer says one was.
      emailDelivery = { status: "not_sent", reason: "already_a_member" };
    } else if (teacherEmail) {
      // Invite path on the canonical rails: seat-checked, curriculum-only
      // permission scope, hashed token, 72h TTL, durable email.
      const [existingInvite] = await db
        .select()
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.learnerId, learnerId),
            eq(learnerTeachers.teacherEmail, teacherEmail),
          ),
        )
        .orderBy(desc(learnerTeachers.createdAt))
        .limit(1);

      if (existingInvite && existingInvite.status === "ACCEPTED") {
        resolvedTeacherUserId = existingInvite.teacherUserId;
        inviteId = existingInvite.id;
        emailDelivery = { status: "not_sent", reason: "already_a_member" };
      } else if (existingInvite && existingInvite.status === "PENDING") {
        inviteId = existingInvite.id;
        // An invitation is already out; this request sends no second email.
        emailDelivery = { status: "not_sent", reason: "invitation_already_pending" };
      } else {
        const rawToken = crypto.randomBytes(32).toString("base64url");
        try {
          inviteId = await withSeatReservation(
            db,
            learner.tenantId,
            learnerId,
            "teacher",
            async ({ tx }) => {
              const [row] = await tx
                .insert(learnerTeachers)
                .values({
                  tenantId: learner.tenantId,
                  learnerId,
                  teacherEmail,
                  invitedBy: claims.sub,
                  status: "PENDING",
                  source: "parent_invited",
                  permissions: ["curriculum_manage"],
                  tokenHash: hashToken(rawToken),
                  expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000),
                } as any)
                .returning({ id: learnerTeachers.id });
              return row!.id as string;
            },
            { source: "family_invitation", userId: claims.sub },
          );
        } catch (err) {
          if (err instanceof SeatLimitError) {
            return reply.code(409).send({
              error: `Cannot add teacher: ${err.entitlement.denialReason}`,
              entitlement: err.entitlement,
            });
          }
          throw err;
        }
        try {
          const [inviter] = await db
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, claims.sub));
          const sent = await sendTeamInviteEmail(db, app, {
            to: teacherEmail,
            role: "teacher",
            learnerName: learner.name,
            inviterName: inviter?.name || "A parent",
            token: rawToken,
            tenantId: learner.tenantId,
            learnerId,
          });
          emailDelivery = sent;
        } catch (err) {
          emailDelivery = {
            status: "failed",
            reason: err instanceof TeamInviteEmailError ? err.reason : "email_error",
          };
        }
      }
    }

    const [row] = await db
      .insert(curriculumRequests)
      .values({
        tenantId: learner.tenantId,
        learnerId,
        parentId: claims.sub,
        teacherUserId: resolvedTeacherUserId,
        teacherEmail: resolvedTeacherUserId ? null : teacherEmail,
        inviteId,
        subject,
        gradeLevel: body.gradeLevel ? String(body.gradeLevel).slice(0, 20) : null,
        courseName: body.courseName ? String(body.courseName).slice(0, 255) : null,
        academicYear: body.academicYear ? String(body.academicYear).slice(0, 20) : null,
        term: body.term ? String(body.term).slice(0, 32) : null,
        message: body.message ? String(body.message).slice(0, 4000) : null,
        status: emailDelivery.status === "failed" ? "SENT" : resolvedTeacherUserId ? "DELIVERED" : "SENT",
        expiresAt,
        statusEvents: [statusEvent(null, "SENT", claims.sub)],
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_REQUEST_CREATED",
      tenantId: learner.tenantId,
      learnerId,
      resourceId: row.id,
      details: { subject, teacherKind: teacherUserId ? "existing" : "invited", expiresDays },
      actor: { userId: claims.sub, role: claims.role },
    });

    return reply.code(201).send({ request: requestDto(row), emailDelivery });
  });

  /** Parent view: all requests for a learner. */
  app.get("/api/learners/:learnerId/curriculum-requests", { schema: listLearnerCurriculumRequestsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learner id" });
    const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!owns && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Not authorized", code: "parent_owner_required" });
    }
    const rows = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.learnerId, learnerId))
      .orderBy(desc(curriculumRequests.createdAt));
    const out = [];
    for (const row of rows) {
      out.push(requestDto(row, await effectiveStatus(db, row, claims.sub)));
    }
    return { requests: out };
  });

  /**
   * Teacher inbox. Requests appear ONLY once the relationship invite is
   * ACCEPTED — email-only requests are lazily linked to the teacher's user
   * id here, at which point they become DELIVERED.
   */
  app.get("/api/teacher/curriculum-requests", { schema: listTeacherCurriculumRequestsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "TEACHER") {
      return reply.code(403).send({ error: "Teacher role required" });
    }

    // Link email-addressed requests whose relationship has since been
    // accepted by this teacher.
    if (claims.email) {
      const unlinked = await db
        .select()
        .from(curriculumRequests)
        .where(
          and(
            eq(curriculumRequests.teacherEmail, claims.email.toLowerCase()),
            inArray(curriculumRequests.status, ["SENT", "DELIVERED"]),
          ),
        );
      for (const row of unlinked) {
        const [rel] = await db
          .select({ id: learnerTeachers.id, status: learnerTeachers.status })
          .from(learnerTeachers)
          .where(
            and(
              eq(learnerTeachers.learnerId, row.learnerId),
              eq(learnerTeachers.teacherUserId, claims.sub),
              eq(learnerTeachers.status, "ACCEPTED"),
            ),
          );
        // The legacy row is the invite record; the RELATIONSHIP is decided
        // canonically (a tombstoned grant never links a request).
        if (rel && (await liveTeacherRelationship(claims, row.learnerId))) {
          await db
            .update(curriculumRequests)
            .set({ teacherUserId: claims.sub, teacherEmail: null, inviteId: rel.id, updatedAt: new Date() })
            .where(eq(curriculumRequests.id, row.id));
          await appendStatus(db, { ...row, teacherUserId: claims.sub }, "DELIVERED", claims.sub);
        }
      }
    }

    const rows = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.teacherUserId, claims.sub))
      .orderBy(desc(curriculumRequests.createdAt));

    const out = [];
    for (const row of rows) {
      // The relationship must STILL be live — suspension / revocation /
      // expiry (canonical grant OR legacy row) hides the inbox entry
      // immediately. Audit A01 (C01 fix round 3, F5): the canonical,
      // tombstone-aware teacher decision, not "an ACCEPTED row exists"; a
      // lookup failure is a closed inbox.
      let live: boolean;
      try {
        live = await liveTeacherRelationship(claims, row.learnerId);
      } catch {
        return sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
      }
      if (!live) continue;
      const [learner] = await db
        .select({ name: learners.name, gradeLevel: learners.gradeLevel })
        .from(learners)
        .where(eq(learners.id, row.learnerId));
      out.push({
        ...requestDto(row, await effectiveStatus(db, row, claims.sub)),
        // Minimal-disclosure learner context: name/grade/subject only.
        learnerName: learner?.name ?? null,
        learnerGrade: learner?.gradeLevel ?? null,
      });
    }
    return { requests: out };
  });

  /** Teacher accepts / declines / starts work; parent may not use this. */
  app.patch("/api/curriculum-requests/:requestId", { schema: actOnCurriculumRequestSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { requestId } = request.params as { requestId: string };
    if (!isUuid(requestId)) return reply.code(400).send({ error: "Invalid request id" });
    const body = (request.body ?? {}) as { action?: string; reason?: string };
    const action = String(body.action || "");

    const [row] = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, requestId));
    if (!row) return reply.code(404).send({ error: "Request not found" });
    if (row.teacherUserId !== claims.sub || claims.role !== "TEACHER") {
      return reply.code(403).send({ error: "Not authorized for this request" });
    }
    // The relationship must be LIVE by the canonical decision (C01 fix round
    // 3, F5/F8): a revoked / expired / suspended teacher cannot act on a
    // request for a learner they can no longer read.
    let relationship: Awaited<ReturnType<typeof resolveTeacherLink>>;
    try {
      relationship = await resolveTeacherLink(db, { sub: claims.sub, tenantId: claims.tenantId }, row.learnerId);
    } catch {
      return sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
    }
    if (!relationship.allow) return sendLearnerReadDenied(reply, relationship);

    const status = await effectiveStatus(db, row, claims.sub);
    const transitions: Record<string, { from: string[]; to: string; event: "CURRICULUM_REQUEST_ACCEPTED" | "CURRICULUM_REQUEST_DECLINED" }> = {
      accept: { from: ["SENT", "DELIVERED"], to: "ACCEPTED", event: "CURRICULUM_REQUEST_ACCEPTED" },
      decline: { from: ["SENT", "DELIVERED", "ACCEPTED"], to: "DECLINED", event: "CURRICULUM_REQUEST_DECLINED" },
      start: { from: ["ACCEPTED"], to: "IN_PROGRESS", event: "CURRICULUM_REQUEST_ACCEPTED" },
    };
    const t = transitions[action];
    if (!t) return reply.code(400).send({ error: "action must be accept, decline, or start" });
    if (!t.from.includes(status)) {
      if (status === t.to) return { request: requestDto(row, status), idempotent: true };
      return reply.code(409).send({ error: `Cannot ${action} a ${status} request` });
    }

    await appendStatus(db, row, t.to, claims.sub, {
      declineReason: action === "decline" ? String(body.reason || "").slice(0, 1000) || null : row.declineReason,
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: t.event,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      resourceId: row.id,
      details: { action, reason: body.reason ?? null },
      actor: { userId: claims.sub, role: claims.role },
    });
    await notifyParentOfRequest(db, app, {
      parentId: row.parentId,
      learnerId: row.learnerId,
      type: `curriculum_request_${t.to.toLowerCase()}`,
      title:
        t.to === "DECLINED"
          ? `Curriculum request for ${row.subject} was declined`
          : `Your ${row.subject} curriculum request was ${t.to === "IN_PROGRESS" ? "started" : "accepted"}`,
    });
    if (t.to === "DECLINED") {
      // Durable email for the terminal decline (F-20 outbox rail).
      try {
        const [parentRow] = await db
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, row.parentId));
        const [learnerRow] = await db
          .select({ name: learners.name })
          .from(learners)
          .where(eq(learners.id, row.learnerId));
        if (parentRow?.email) {
          await sendCurriculumUpdateEmail(db, familyRouteLog.logger, {
            to: parentRow.email,
            learnerId: row.learnerId,
            learnerFirstName: String(learnerRow?.name || "Your learner").split(/\s+/)[0]!,
            subject: row.subject,
            kind: "declined",
            tenantId: row.tenantId,
          });
        }
      } catch (err: any) {
        familyRouteLog.logger.warn({ err: err?.message }, "decline email failed");
      }
    }
    const [updated] = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, requestId));
    return { request: requestDto(updated) };
  });

  /** Parent resends (renews) an open or expired request. */
  app.post("/api/curriculum-requests/:requestId/resend", { schema: resendCurriculumRequestSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { requestId } = request.params as { requestId: string };
    if (!isUuid(requestId)) return reply.code(400).send({ error: "Invalid request id" });
    const [row] = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, requestId));
    if (!row) return reply.code(404).send({ error: "Request not found" });
    if (row.parentId !== claims.sub && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Not authorized" });
    }
    const status = await effectiveStatus(db, row, claims.sub);
    if (!["SENT", "DELIVERED", "EXPIRED"].includes(status)) {
      return reply.code(409).send({ error: `Cannot resend a ${status} request` });
    }
    const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
    if (!rl.ok) {
      return reply
        .code(429)
        .header("Retry-After", String(Math.ceil(rl.retryAfterMs / 1000)))
        .send({ error: `Invite rate limit exceeded (${rl.window}). Try again later.` });
    }

    let emailDelivery: TeamInviteEmailDelivery = {
      status: "sent",
    };
    // Email-invited teacher who hasn't accepted yet → rotate the invite
    // token and re-send the canonical invite email.
    if (!row.teacherUserId && row.inviteId) {
      const [invite] = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.id, row.inviteId));
      if (invite && invite.status === "PENDING") {
        const rawToken = crypto.randomBytes(32).toString("base64url");
        await db
          .update(learnerTeachers)
          .set({
            tokenHash: hashToken(rawToken),
            expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000),
          })
          .where(eq(learnerTeachers.id, invite.id));
        try {
          const [learner] = await db
            .select({ name: learners.name })
            .from(learners)
            .where(eq(learners.id, row.learnerId));
          const [inviter] = await db
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, claims.sub));
          const sent = await sendTeamInviteEmail(db, app, {
            to: invite.teacherEmail,
            role: "teacher",
            learnerName: learner?.name || "your student",
            inviterName: inviter?.name || "A parent",
            token: rawToken,
            tenantId: row.tenantId,
            learnerId: row.learnerId,
          });
          emailDelivery = sent;
        } catch (err) {
          emailDelivery = {
            status: "failed",
            reason: err instanceof TeamInviteEmailError ? err.reason : "email_error",
          };
        }
      }
    }

    await appendStatus(db, { ...row, status }, "SENT", claims.sub, {
      expiresAt: new Date(Date.now() + DEFAULT_EXPIRY_DAYS * 24 * 3600 * 1000),
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_REQUEST_RESENT",
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      resourceId: row.id,
      details: { previousStatus: status },
      actor: { userId: claims.sub, role: claims.role },
    });
    const [updated] = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, requestId));
    return { request: requestDto(updated), emailDelivery };
  });

  /** Parent cancels an open request; unpublished drafts can never activate. */
  app.post("/api/curriculum-requests/:requestId/cancel", { schema: cancelCurriculumRequestSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { requestId } = request.params as { requestId: string };
    if (!isUuid(requestId)) return reply.code(400).send({ error: "Invalid request id" });
    const [row] = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, requestId));
    if (!row) return reply.code(404).send({ error: "Request not found" });
    if (row.parentId !== claims.sub && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Not authorized" });
    }
    const status = await effectiveStatus(db, row, claims.sub);
    if (status === "PUBLISHED") {
      return reply.code(409).send({ error: "A published request cannot be cancelled" });
    }
    if (status === "CANCELLED") return { request: requestDto(row, status), idempotent: true };

    await appendStatus(db, { ...row, status }, "CANCELLED", claims.sub);
    // Any linked, still-unpublished draft is archived so it can never
    // become active through a later publish.
    if (row.linkedVersionId) {
      await db
        .update(curriculumVersions)
        .set({ status: "ARCHIVED", updatedAt: new Date() })
        .where(
          and(
            eq(curriculumVersions.id, row.linkedVersionId),
            inArray(curriculumVersions.status, ["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED"]),
          ),
        );
    }
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_REQUEST_CANCELLED",
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      resourceId: row.id,
      details: { previousStatus: status },
      actor: { userId: claims.sub, role: claims.role },
    });
    const [updated] = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, requestId));
    return { request: requestDto(updated) };
  });
}
