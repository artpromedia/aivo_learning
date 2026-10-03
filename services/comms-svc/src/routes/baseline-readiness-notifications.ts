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
import { eq } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import { users, learners } from "@aivo/db";
import { sendEmail } from "../lib/postmark.js";
import { isEmailConfigured as isConfigured } from "../lib/email-dispatch.js";
import { emitCommsAudit } from "../lib/audit.js";
import { insertParentInAppNotificationOnce } from "../lib/in-app-notifications.js";
import { pushToUser } from "../lib/device-tokens.js";
import { matchesInternalServiceToken } from "@aivo/security";

const logger = createLogger("comms-svc:baseline-readiness-notifications");

/** Blocker-code families that mean the parent has a decision to make. */
const DECISION_CODE_PREFIXES = [
  "member_declined",
  "invitation_expired",
  "relationship_revoked",
  "relationship_suspended",
  "evidence_invalidated",
];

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
  const needsDecision = codes.some(
    (c) =>
      typeof c === "string" &&
      DECISION_CODE_PREFIXES.some((p) => c === p || c.includes(`:${p}`) || c.startsWith(`${p}:`)),
  );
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
          .select({ id: learners.id, name: learners.name, parentId: learners.parentId })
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
