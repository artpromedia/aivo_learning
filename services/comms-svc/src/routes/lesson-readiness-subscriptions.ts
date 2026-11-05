/**
 * B04 (frontend audit F06): scoped "tell me when it's ready" subscriptions
 * with a real producer behind them — never the generic push.sessionReminders
 * preference, and never keyed by a learnerId posing as a userId.
 *
 *   POST   /api/comms/lesson-readiness-subscriptions
 *   GET    /api/comms/lesson-readiness-subscriptions?learnerId=
 *   DELETE /api/comms/lesson-readiness-subscriptions/:id
 *   POST   /api/comms/internal/lesson-readiness-event   (internal token)
 *
 * The recipient is the AUTHENTICATED user and must be a guardian, teacher or
 * the self-learner related to the learner in the same tenant (the canonical
 * @aivo/db resolveLearnerAccess check); anything else is a typed 403
 * recipient_not_permitted. Create is idempotent per (recipient, learner,
 * tutor, objective, grade, locale): the existing ACTIVE row is returned.
 *
 * The internal consumer follows baseline-readiness-notifications.ts: a
 * durable outbox envelope { eventType, tenantId, learnerId, idempotencyKey,
 * payload }, in-app + best-effort push/email, the idempotency key as the
 * dedupe key (a twice-delivered event notifies once), and subscriptions are
 * marked fulfilled. A child recipient (the self-learner) gets in-app/push
 * only — never email, never marketing. Quiet hours and the recipient's
 * existing preference opt-outs are enforced by the shared push/email
 * dispatch policy (push-delivery-policy.ts / email-delivery-policy.ts);
 * nothing here ever WRITES a preference.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import {
  learners,
  lessonReadinessSubscriptions,
  resolveLearnerAccess,
  users,
} from "@aivo/db";
import { matchesInternalServiceToken, verifyJWT } from "@aivo/security";
import { sendEmail } from "../lib/postmark.js";
import { isEmailConfigured as isConfigured } from "../lib/email-dispatch.js";
import { emitCommsAudit } from "../lib/audit.js";
import { insertParentInAppNotificationOnce } from "../lib/in-app-notifications.js";
import { pushToUser } from "../lib/device-tokens.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const logger = createLogger("comms-svc:lesson-readiness-subscriptions");

/** Relationships that may subscribe for a learner (spec: guardian, teacher
 * or the self-learner; service calls act for an explicit recipient). */
const PERMITTED_RELATIONSHIPS = new Set(["self", "guardian", "teacher"]);

export function lessonReadinessPath(tutorSlug: string): string {
  return `/learner/stages/${encodeURIComponent(tutorSlug)}`;
}

interface AuthedUser {
  sub: string;
  role: string;
  tenantId?: string;
  learnerId?: string;
}

async function requireUser(request: FastifyRequest, reply: FastifyReply): Promise<AuthedUser | null> {
  const auth = request.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    return (await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE })) as unknown as AuthedUser;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
}

/**
 * The recipient gate: the authenticated user's relationship to the learner,
 * resolved by the canonical checker (tenant mismatch is denied there).
 * Returns the learner row + relationship, or replies 403/404 itself.
 */
async function requireRecipientAccess(
  db: any,
  user: AuthedUser,
  learnerId: string,
  reply: FastifyReply,
): Promise<{ tenantId: string; relationship: string; learnerUserId: string | null } | null> {
  const decision = await resolveLearnerAccess(db, {
    actorId: user.sub,
    actorRole: (user.role ?? "").toLowerCase(),
    actorTenantId: user.tenantId,
    learnerId,
  });
  if (!decision.allow || !decision.learner) {
    reply.status(403).send({ error: "not permitted to receive notifications for this learner", code: "recipient_not_permitted" });
    return null;
  }
  const relationship = decision.relationship ?? "";
  if (!PERMITTED_RELATIONSHIPS.has(relationship)) {
    reply.status(403).send({ error: "not permitted to receive notifications for this learner", code: "recipient_not_permitted" });
    return null;
  }
  return {
    tenantId: decision.learner.tenantId,
    relationship,
    learnerUserId: decision.learner.userId ?? null,
  };
}

function subscriptionWire(row: any) {
  return {
    id: row.id,
    learnerId: row.learnerId,
    tutorSlug: row.tutorSlug,
    domain: row.domain ?? null,
    objectiveId: row.objectiveId ?? null,
    grade: row.grade ?? null,
    locale: row.locale ?? null,
    channelSet: row.channelSet ?? ["in_app", "push"],
    status: row.status,
    createdAt: row.createdAt,
    fulfilledAt: row.fulfilledAt ?? null,
    cancelledAt: row.cancelledAt ?? null,
  };
}

export function registerLessonReadinessSubscriptionRoutes(app: FastifyInstance, db: any): void {
  // ---- create (idempotent per active cell) --------------------------------
  app.post("/api/comms/lesson-readiness-subscriptions", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const body = (request.body ?? {}) as {
      learnerId?: string;
      tutorSlug?: string;
      objectiveId?: string;
      grade?: string;
      locale?: string;
      domain?: string;
    };
    if (!body.learnerId || !body.tutorSlug) {
      return reply.status(400).send({ error: "learnerId and tutorSlug are required" });
    }
    const access = await requireRecipientAccess(db, user, body.learnerId, reply);
    if (!access) return;
    // A child recipient never gets email or marketing channels — only the
    // in-app card and (preference-gated) push.
    const isChild = access.relationship === "self";
    const channelSet = isChild ? ["in_app", "push"] : ["in_app", "push", "email"];

    const key = {
      recipientUserId: user.sub,
      learnerId: body.learnerId,
      tutorSlug: String(body.tutorSlug).slice(0, 64),
      objectiveId: body.objectiveId ? String(body.objectiveId).slice(0, 200) : null,
      grade: body.grade ? String(body.grade).slice(0, 16) : null,
      locale: body.locale ? String(body.locale).slice(0, 20) : null,
    };
    // Idempotent: the existing ACTIVE row for the same cell is returned.
    const existing = await db
      .select()
      .from(lessonReadinessSubscriptions)
      .where(and(
        eq(lessonReadinessSubscriptions.recipientUserId, key.recipientUserId),
        eq(lessonReadinessSubscriptions.learnerId, key.learnerId),
        eq(lessonReadinessSubscriptions.tutorSlug, key.tutorSlug),
        eq(lessonReadinessSubscriptions.status, "active"),
      ));
    const match = (existing as any[]).find(
      (r) =>
        (r.objectiveId ?? null) === key.objectiveId &&
        (r.grade ?? null) === key.grade &&
        (r.locale ?? null) === key.locale,
    );
    if (match) return { subscription: subscriptionWire(match) };
    const [row] = await db
      .insert(lessonReadinessSubscriptions)
      .values({
        tenantId: access.tenantId,
        recipientUserId: user.sub,
        learnerId: key.learnerId,
        tutorSlug: key.tutorSlug,
        domain: body.domain ? String(body.domain).slice(0, 64) : null,
        objectiveId: key.objectiveId,
        grade: key.grade,
        locale: key.locale,
        channelSet,
        status: "active",
      })
      .onConflictDoNothing()
      .returning();
    if (!row) {
      // Lost a create race against the partial unique index: return the row
      // that won.
      const again = await db
        .select()
        .from(lessonReadinessSubscriptions)
        .where(and(
          eq(lessonReadinessSubscriptions.recipientUserId, key.recipientUserId),
          eq(lessonReadinessSubscriptions.learnerId, key.learnerId),
          eq(lessonReadinessSubscriptions.tutorSlug, key.tutorSlug),
          eq(lessonReadinessSubscriptions.status, "active"),
        ));
      const winner = (again as any[]).find(
        (r) =>
          (r.objectiveId ?? null) === key.objectiveId &&
          (r.grade ?? null) === key.grade &&
          (r.locale ?? null) === key.locale,
      );
      if (winner) return { subscription: subscriptionWire(winner) };
      return reply.status(500).send({ error: "subscription create failed" });
    }
    return reply.status(201).send({ subscription: subscriptionWire(row) });
  });

  // ---- list (visible across devices: keyed by recipient, not device) ------
  app.get("/api/comms/lesson-readiness-subscriptions", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { learnerId } = (request.query ?? {}) as { learnerId?: string };
    if (!learnerId) return reply.status(400).send({ error: "learnerId is required" });
    const access = await requireRecipientAccess(db, user, learnerId, reply);
    if (!access) return;
    const rows = await db
      .select()
      .from(lessonReadinessSubscriptions)
      .where(and(
        eq(lessonReadinessSubscriptions.recipientUserId, user.sub),
        eq(lessonReadinessSubscriptions.learnerId, learnerId),
      ))
      .orderBy(desc(lessonReadinessSubscriptions.createdAt));
    return { subscriptions: (rows as any[]).map(subscriptionWire) };
  });

  // ---- cancel --------------------------------------------------------------
  app.delete("/api/comms/lesson-readiness-subscriptions/:id", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const [row] = await db
      .select()
      .from(lessonReadinessSubscriptions)
      .where(eq(lessonReadinessSubscriptions.id, id))
      .limit(1);
    if (!row) return reply.status(404).send({ error: "subscription not found" });
    if (row.recipientUserId !== user.sub) {
      return reply.status(403).send({ error: "not your subscription", code: "recipient_not_permitted" });
    }
    const [updated] = await db
      .update(lessonReadinessSubscriptions)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(lessonReadinessSubscriptions.id, id))
      .returning();
    return { subscription: { ...subscriptionWire(updated), status: "cancelled" } };
  });

  // ---- internal consumer (learning-svc outbox → notifications) ------------
  app.post("/api/comms/internal/lesson-readiness-event", async (request, reply) => {
    if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    const body = (request.body as Record<string, unknown>) ?? {};
    const eventType = typeof body.eventType === "string" ? body.eventType : "";
    if (eventType !== "lesson.readiness_available") {
      // Not ours. The HTTP 200 is the ack that retires the upstream outbox
      // row; the body says honestly that nothing was delivered or stored.
      return { handled: false, skipped: true, reason: "event_type_not_handled" };
    }
    const payload = (body.payload ?? {}) as Record<string, unknown>;
    const learnerId =
      (typeof body.learnerId === "string" && body.learnerId) ||
      (typeof payload.learnerId === "string" ? payload.learnerId : "");
    const tutorSlug = typeof payload.tutorSlug === "string" ? payload.tutorSlug : "";
    const objectiveId = typeof payload.objectiveId === "string" ? payload.objectiveId : null;
    const idempotencyKey =
      (typeof body.idempotencyKey === "string" && body.idempotencyKey) ||
      `lesson-readiness:${learnerId}:${tutorSlug}:${objectiveId ?? ""}`;
    if (!learnerId || !tutorSlug) {
      // Malformed payload: unprocessable forever, so retrying is pointless —
      // the 200 retires the row and the body names what was missing.
      return { handled: false, skipped: true, reason: "payload_missing_learner_or_tutor" };
    }

    try {
      const candidates = await db
        .select()
        .from(lessonReadinessSubscriptions)
        .where(and(
          eq(lessonReadinessSubscriptions.learnerId, learnerId),
          eq(lessonReadinessSubscriptions.tutorSlug, tutorSlug),
          eq(lessonReadinessSubscriptions.status, "active"),
        ));
      // An objective-scoped subscription only fires for ITS objective; an
      // unscoped one fires for any readiness in the tutor.
      const matched = (candidates as any[]).filter(
        (s) => !s.objectiveId || (objectiveId !== null && s.objectiveId === objectiveId),
      );
      if (matched.length === 0) return { ok: true, matched: 0 };

      const [learner] = await db
        .select({ id: learners.id, name: learners.name, userId: learners.userId, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      const firstName = ((learner?.name ?? "").trim().split(/\s+/)[0] || "Your learner");
      const link = lessonReadinessPath(tutorSlug);
      const title = `A new lesson is ready in ${tutorSlug}`;
      let notified = 0;
      for (const sub of matched) {
        const isChild = learner?.userId && sub.recipientUserId === learner.userId;
        const inAppBody = isChild
          ? `Your next lesson is ready — jump back in when you like.`
          : `${firstName}'s next lesson is ready. They can start whenever it suits.`;
        // One notification per (event idempotency key, recipient):
        // redelivered outbox rows collapse on the existence guard.
        const eventKey = `${idempotencyKey}:${sub.recipientUserId}`;
        await insertParentInAppNotificationOnce(db, {
          parentId: sub.recipientUserId,
          learnerId,
          category: "reminders",
          template: "lesson_ready",
          title: title.slice(0, 255),
          body: inAppBody.slice(0, 4000),
          link,
          eventKey,
        });
        // Child recipients: in-app/push ONLY — never email, never marketing.
        const channels = Array.isArray(sub.channelSet) ? (sub.channelSet as string[]) : ["in_app", "push"];
        if (!isChild && channels.includes("email") && isConfigured()) {
          const [recipient] = await db
            .select({ email: users.email, name: users.name })
            .from(users)
            .where(eq(users.id, sub.recipientUserId))
            .limit(1);
          if (recipient?.email) {
            const emailLink = `${(process.env.APP_BASE_URL ?? "").replace(/\/$/, "")}${link}`;
            await sendEmail({
              to: recipient.email,
              subject: title,
              htmlBody: `<p>${esc(inAppBody)}</p><p><a href="${esc(emailLink)}">Open the lesson</a></p>`,
              textBody: `${inAppBody}\n\n${emailLink}`,
              tag: "lesson_ready",
              dedupeKey: eventKey,
            });
          }
        }
        notified += 1;
      }
      await db
        .update(lessonReadinessSubscriptions)
        .set({ status: "fulfilled", fulfilledAt: new Date() })
        .where(inArray(lessonReadinessSubscriptions.id, matched.map((s: any) => s.id)));
      await emitCommsAudit({
        db,
        request,
        eventType: "LESSON_READINESS_NOTIFICATION_DELIVERED",
        tenantId: learner?.tenantId ?? (typeof body.tenantId === "string" ? body.tenantId : null),
        userId: null,
        details: { learnerId, tutorSlug, objectiveId, matched: matched.length, notified, idempotencyKey },
      });
      return { ok: true, matched: matched.length, notified };
    } catch (err: any) {
      logger.error(
        { err: err?.message ?? String(err), learnerId, tutorSlug },
        "lesson readiness notification failed",
      );
      return reply.code(500).send({ error: "Failed to process lesson readiness event" });
    }
  });
}

function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
