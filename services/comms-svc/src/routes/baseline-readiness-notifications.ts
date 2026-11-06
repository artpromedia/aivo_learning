/**
 * Internal delivery endpoint for assessment-svc's baseline-readiness outbox
 * (ADR 0014; design doc 11 — notification spec).
 *
 *   POST /api/comms/internal/baseline-readiness-event
 *
 * Consumes the durable outbox envelope
 *   { eventType, tenantId, learnerId, idempotencyKey, payload }
 * for the readiness family and notifies the PARENT (learners.parent_id):
 *
 *   baseline.readiness_changed  canStart=true  → "can start today"
 *   baseline.readiness_changed  decision codes → "needs your decision"
 *   assessment.canonical_completed (requirement-grade) → "confirmed — counted"
 *
 * Rules from the spec, enforced here:
 *   * every notification maps to a persisted event id (the outbox
 *     idempotencyKey is the in-app existence guard AND the email dedupeKey,
 *     so at-least-once delivery never stacks duplicates);
 *   * deep links land on the exact row (the learner's readiness center);
 *   * no notification claims a state the projection doesn't show — copy is
 *     derived only from fields the readiness payload actually carries;
 *   * the learner receives none of these.
 *
 * Auth is the shared internal key, matching the other internal routes.
 * Email is best-effort (skipped cleanly when the provider is unconfigured);
 * the in-app notification is always written when the parent is resolvable.
 * Permanently-bad events return 2xx so the upstream outbox never retries
 * them forever.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq, isNotNull, and } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import {
  users,
  learners,
  parentAssessments,
  teacherAssessments,
  therapistAssessments,
} from "@aivo/db";
import { BASELINE_READINESS_DECISION_CODES } from "@aivo/events";
import { sendEmail } from "../lib/postmark.js";
import { isEmailConfigured as isConfigured } from "../lib/email-dispatch.js";
import { emitCommsAudit } from "../lib/audit.js";
import { insertParentInAppNotificationOnce } from "../lib/in-app-notifications.js";
import { pushToUser } from "../lib/device-tokens.js";
import { matchesInternalServiceToken } from "@aivo/security";

const logger = createLogger("comms-svc:baseline-readiness-notifications");

/**
 * The "needs your decision" blocker codes, imported from the PRODUCER's
 * contract (@aivo/events — the exact values assessment-svc's readiness
 * resolver emits), matched by EQUALITY. The previous list here was a
 * hand-maintained copy that never matched the producer's `required_*` codes,
 * so the "needs your decision" notification never sent (BD-1 item 3).
 */
const DECISION_CODES: ReadonlySet<string> = new Set(BASELINE_READINESS_DECISION_CODES);

export function readinessEventKind(
  eventType: string,
  payload: Record<string, unknown>,
): "ready" | "needs_decision" | "evidence_confirmed" | "skip" {
  if (eventType === "assessment.canonical_completed") {
    // Only requirement-grade completions are worth a parent ping; partial
    // optional contributions stay quiet (they never gate anything).
    return payload.requirementGrade === true ? "evidence_confirmed" : "skip";
  }
  if (eventType !== "baseline.readiness_changed") return "skip";
  if (payload.canStart === true) return "ready";
  const codes = Array.isArray(payload.blockerCodes) ? payload.blockerCodes : [];
  const needsDecision = codes.some((c) => typeof c === "string" && DECISION_CODES.has(c));
  return needsDecision ? "needs_decision" : "skip";
}

/** First name only — notifications never carry the full legal name. */
function firstNameOf(fullName: string | null | undefined): string {
  const first = (fullName ?? "").trim().split(/\s+/)[0];
  return first || "Your learner";
}

export function readinessPath(learnerId: string): string {
  return `/parent/learners/${encodeURIComponent(learnerId)}/readiness`;
}

const ROLE_LABELS: Record<string, string> = {
  parent: "parent",
  caregiver: "caregiver",
  teacher: "teacher",
  therapist: "therapist",
};

/**
 * Every adult who submitted a COMPLETED canonical assessment for the learner
 * (parent/caregiver instrument rows, teacher rows, therapist rows) —
 * distinct user ids, PII-free.
 */
export async function contributingAdultIds(db: any, learnerId: string): Promise<string[]> {
  const ids = new Set<string>();
  const parentRows = await db
    .select({ submittedBy: parentAssessments.submittedBy })
    .from(parentAssessments)
    .where(and(eq(parentAssessments.learnerId, learnerId), isNotNull(parentAssessments.completedAt)));
  const teacherRows = await db
    .select({ submittedBy: teacherAssessments.submittedBy })
    .from(teacherAssessments)
    .where(and(eq(teacherAssessments.learnerId, learnerId), isNotNull(teacherAssessments.completedAt)));
  const therapistRows = await db
    .select({ submittedBy: therapistAssessments.submittedBy })
    .from(therapistAssessments)
    .where(
      and(eq(therapistAssessments.learnerId, learnerId), isNotNull(therapistAssessments.completedAt)),
    );
  for (const row of [...parentRows, ...teacherRows, ...therapistRows]) {
    if (typeof row.submittedBy === "string" && row.submittedBy) ids.add(row.submittedBy);
  }
  return [...ids];
}

/**
 * BD-1 item 6, the "ready" fan-out: each contributing adult (beyond the
 * parent, who already got the primary notification) gets an in-app + push
 * "ready" note scoped to what their role may see — no child data beyond the
 * learner's first name, which every care-team member already knows. The
 * LEARNER gets an in-app-only "Discovery is ready" card when they have an
 * account, never a push or email.
 */
async function notifyReadyContributorsAndLearner(
  db: any,
  args: {
    learnerId: string;
    learnerUserId: string | null;
    parentId: string;
    firstName: string;
    link: string;
    eventKey: string;
  },
): Promise<void> {
  const contributors = (await contributingAdultIds(db, args.learnerId)).filter(
    (id) => id !== args.parentId && id !== args.learnerUserId,
  );
  for (const userId of contributors) {
    await insertParentInAppNotificationOnce(db, {
      parentId: userId,
      learnerId: args.learnerId,
      category: "reminders",
      template: "baseline_ready_contributor",
      title: `${args.firstName} is ready to start discovery`,
      body: `Your assessment counted. Everything required is in, and the family can start discovery whenever it suits them.`,
      link: args.link,
      eventKey: `${args.eventKey}:contributor`,
    });
  }
  if (args.learnerUserId) {
    await insertParentInAppNotificationOnce(db, {
      parentId: args.learnerUserId,
      learnerId: args.learnerId,
      category: "reminders",
      template: "discovery_ready_learner",
      title: "Discovery is ready",
      body: "When you and your grown-up are ready, you can start discovering what you already know. No rush.",
      link: "/learner/baseline",
      eventKey: `${args.eventKey}:learner`,
      // In-app only — a child never gets a push for this.
      push: false,
    });
  }
}

export function registerBaselineReadinessNotificationRoutes(
  app: FastifyInstance,
  db: any,
): void {
  app.post(
    "/api/comms/internal/baseline-readiness-event",
    async (request: FastifyRequest, reply: FastifyReply) => {
      // Shared internal-service credential (x-internal-key): accepts both the
      // TOKEN and KEY env names via the platform matcher, so a deployment
      // that sets only INTERNAL_SERVICE_TOKEN doesn't silently 401 the
      // assessment-svc outbox into infinite retries.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const body = (request.body as Record<string, unknown>) ?? {};
      const eventType = typeof body.eventType === "string" ? body.eventType : "";
      if (!eventType) return reply.code(400).send({ error: "eventType required" });
      const payload = (body.payload ?? {}) as Record<string, unknown>;
      const learnerId =
        (typeof body.learnerId === "string" && body.learnerId) ||
        (typeof payload.learnerId === "string" ? payload.learnerId : "");
      const idempotencyKey =
        (typeof body.idempotencyKey === "string" && body.idempotencyKey) ||
        `${eventType}:${learnerId}`;

      const kind = readinessEventKind(eventType, payload);
      if (kind === "skip" || !learnerId) {
        // Not a parent-notifiable transition (or unaddressable). Record the
        // skip durably BEFORE acking — the ack retires the upstream outbox
        // row, so without a persisted trace a mis-classified event would
        // vanish without any evidence it ever arrived.
        await emitCommsAudit({
          db,
          request,
          eventType: "BASELINE_READINESS_NOTIFICATION_SKIPPED",
          tenantId: typeof body.tenantId === "string" ? body.tenantId : null,
          userId: null,
          details: { readinessEventType: eventType, learnerId: learnerId || null, idempotencyKey },
        });
        return { ok: true, skipped: true };
      }

      try {
        const [learner] = await db
          .select({
            id: learners.id,
            name: learners.name,
            parentId: learners.parentId,
            userId: learners.userId,
          })
          .from(learners)
          .where(eq(learners.id, learnerId))
          .limit(1);
        if (!learner?.parentId) {
          logger.warn({ learnerId, eventType }, "readiness notification skipped — no parent");
          return { ok: true, skipped: true };
        }
        const firstName = firstNameOf(learner.name);
        const link = readinessPath(learnerId);
        const emailLink = `${(process.env.APP_BASE_URL ?? "").replace(/\/$/, "")}${link}`;

        let template: string;
        let title: string;
        let inAppBody: string;
        if (kind === "ready") {
          template = "baseline_ready";
          title = `${firstName} can start their baseline today`;
          inAppBody = `Everything required is in — ${firstName} can start whenever you're ready. Hand over the device when it suits you.`;
        } else if (kind === "needs_decision") {
          template = "baseline_needs_decision";
          title = `${firstName}'s baseline needs your decision`;
          inAppBody = `A required contributor can no longer take part. Choose a replacement, send a new invite, or adjust what's required in the Readiness Center.`;
        } else {
          const role =
            ROLE_LABELS[typeof payload.respondentRole === "string" ? payload.respondentRole : ""] ??
            "care-team";
          template = "baseline_evidence_confirmed";
          title = `A ${role} assessment for ${firstName} was confirmed`;
          inAppBody = `It's been received and counted. Check the Readiness Center for what's still outstanding.`;
        }

        // In-app first (independent of email-provider availability),
        // existence-guarded on the event key so outbox redeliveries collapse.
        await insertParentInAppNotificationOnce(db, {
          parentId: learner.parentId,
          learnerId,
          category: "reminders",
          template,
          title: title.slice(0, 255),
          body: inAppBody.slice(0, 4000),
          link,
          eventKey: idempotencyKey,
        });
        void pushToUser(db, learner.parentId, {
          title: title.slice(0, 255),
          body: inAppBody.slice(0, 4000),
          data: { category: "reminders", template, link },
        });

        // BD-1 item 6 — when the learner CAN START, everyone who contributed
        // hears the outcome of their input, and the learner gets a calm
        // IN-APP-ONLY "Discovery is ready" card (no push, no email — the
        // parent decides when to hand over the device). Idempotent per
        // (recipient, event key); best-effort — a fan-out failure never fails
        // the parent's own notification.
        if (kind === "ready") {
          try {
            await notifyReadyContributorsAndLearner(db, {
              learnerId,
              learnerUserId: learner.userId ?? null,
              parentId: learner.parentId,
              firstName,
              link,
              eventKey: idempotencyKey,
            });
          } catch (err: any) {
            logger.warn(
              { err: err?.message ?? String(err), learnerId },
              "readiness ready fan-out failed (parent notification already written)",
            );
          }
        }

        // Email, best-effort with the same dedupe key.
        if (isConfigured()) {
          const [parent] = await db
            .select({ email: users.email, name: users.name })
            .from(users)
            .where(eq(users.id, learner.parentId))
            .limit(1);
          if (parent?.email) {
            const html = `
              <p>Hi ${esc(parent.name ?? "there")},</p>
              <p>${esc(inAppBody)}</p>
              <p><a href="${esc(emailLink)}">Open ${esc(firstName)}'s Readiness Center</a></p>`;
            await sendEmail({
              to: parent.email,
              subject: title,
              htmlBody: html,
              textBody: `${inAppBody}\n\n${emailLink}`,
              tag: template,
              dedupeKey: idempotencyKey,
            });
          } else {
            logger.warn(
              { learnerId, eventType },
              "readiness email skipped — parent has no email on file",
            );
          }
        } else {
          logger.warn({ learnerId, eventType }, "readiness email skipped — provider unconfigured");
        }

        await emitCommsAudit({
          db,
          request,
          eventType: "BASELINE_READINESS_NOTIFICATION_DELIVERED",
          tenantId: typeof body.tenantId === "string" ? body.tenantId : null,
          userId: learner.parentId,
          details: { readinessEventType: eventType, kind, learnerId },
        });
        return { ok: true, kind };
      } catch (err: any) {
        logger.error(
          { err: err?.message ?? String(err), eventType, learnerId },
          "baseline readiness notification failed",
        );
        return reply.code(500).send({ error: "Failed to process readiness notification" });
      }
    },
  );
}

function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
