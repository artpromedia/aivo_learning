/**
 * Qualified content review — reviewer notifications (learning-svc outbox →
 * comms-svc).
 *
 *   POST /api/comms/internal/content-review-event
 *     envelope { eventType, idempotencyKey, payload } with x-internal-key
 *
 * Handled event types (anything else is acknowledged as not ours):
 *   content_review.assigned        — a lease was assigned to a reviewer
 *   content_review.lease_expiring  — the reviewer's lease ends soon
 *   content_review.escalated       — a review group's leases kept expiring;
 *                                    sent to the configured operator inbox
 *
 * The email names the item, the reviewer group, the lease end and where the
 * review packet is — never learner data (review items are curriculum
 * content, not learner records). Email is the channel here, so when email is
 * not configured the route answers 503: the upstream outbox row retries with
 * bounded attempts and then dead-letters, visibly, instead of reporting a
 * notification that never left.
 */
import type { FastifyInstance } from "fastify";
import { matchesInternalServiceToken } from "@aivo/security";
import { sendEmail } from "../lib/postmark.js";
import { isEmailConfigured as isConfigured } from "../lib/email-dispatch.js";
import { simpleArchetype, esc } from "../lib/email-layout.js";
import { emitCommsAudit } from "../lib/audit.js";

const EVENT_TYPES = ["content_review.assigned", "content_review.lease_expiring", "content_review.escalated"] as const;
type EventType = (typeof EVENT_TYPES)[number];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ContentReviewEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Pure: the email for one event, or the reason none can be sent. */
export function contentReviewEmail(eventType: EventType, p: Record<string, unknown>): ContentReviewEmail | { skip: string } {
  const str = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const to = str("to");
  if (!EMAIL_RE.test(to)) return { skip: "no_recipient_address" };
  const title = str("title").slice(0, 200) || `${str("contentKind")} ${str("contentKey")}`;
  const group = str("groupLabel").slice(0, 200);
  const due = str("leaseExpiresAt");
  const packet = str("packetUrl");
  const dueText = due ? new Date(due).toUTCString() : "";
  if (eventType === "content_review.escalated") {
    const subject = `Review escalated: ${title}`;
    const text = `The review group "${group}" for "${title}" has had its lease expire ${str("expiredLeases") || "repeatedly"} times. It is back in the queue and needs a qualified reviewer. Nothing has been approved.`;
    return {
      to,
      subject,
      text,
      html: simpleArchetype({ subject, heading: "A review needs attention", bodyHtml: `<p>${esc(text)}</p>`, ...(packet ? { cta: { href: packet, label: "Open the review queue" } } : {}) }),
    };
  }
  const name = str("reviewerName") || "there";
  const subject = eventType === "content_review.assigned" ? `Review assigned: ${title}` : `Review due soon: ${title}`;
  const lead =
    eventType === "content_review.assigned"
      ? `You have been asked to review "${title}" as: ${group}.`
      : `Your review of "${title}" (${group}) is due soon.`;
  const text = `Hi ${name},\n\n${lead}${dueText ? ` The lease ends ${dueText}.` : ""} Your approval applies only to the exact wording in the review packet; if you need changes, record "changes requested" with a note.${packet ? `\n\nReview packet: ${packet}` : ""}`;
  return {
    to,
    subject,
    text,
    html: simpleArchetype({
      subject,
      heading: eventType === "content_review.assigned" ? "A review is assigned to you" : "Your review is due soon",
      bodyHtml: `<p>Hi ${esc(name)},</p><p>${esc(lead)}${dueText ? ` The lease ends ${esc(dueText)}.` : ""}</p><p>Your approval applies only to the exact wording in the review packet; if you need changes, record "changes requested" with a note.</p>`,
      ...(packet ? { cta: { href: packet, label: "Open the review packet" } } : {}),
    }),
  };
}

export function registerContentReviewEventRoutes(app: FastifyInstance, db: any): void {
  app.post("/api/comms/internal/content-review-event", async (request, reply) => {
    if (!matchesInternalServiceToken(request.headers["x-internal-key"])) return reply.status(401).send({ error: "Unauthorized" });
    const body = (request.body as Record<string, unknown>) ?? {};
    const eventType = typeof body.eventType === "string" ? body.eventType : "";
    if (!(EVENT_TYPES as readonly string[]).includes(eventType)) return { handled: false, skipped: true, reason: "event_type_not_handled" };
    const email = contentReviewEmail(eventType as EventType, (body.payload ?? {}) as Record<string, unknown>);
    // Unroutable forever (no address): the 200 retires the row; the body says so.
    if ("skip" in email) return { handled: false, skipped: true, reason: email.skip };
    if (!isConfigured()) return reply.status(503).send({ error: "email_not_configured", retryable: true });
    const result = await sendEmail({ to: email.to, subject: email.subject, htmlBody: email.html, textBody: email.text, tag: eventType.replace(".", "_") });
    // The email is the only trace that a reviewer was told; record it. The
    // payload is curriculum content, so no learner or tenant is attached. The
    // recipient address stays out of the audit details.
    const payload = (body.payload ?? {}) as Record<string, unknown>;
    await emitCommsAudit({
      db,
      request,
      eventType: "CONTENT_REVIEW_NOTIFICATION_DELIVERED",
      tenantId: null,
      resourceId: result.messageId ?? null,
      details: {
        reviewEventType: eventType,
        status: result.status,
        contentKind: typeof payload.contentKind === "string" ? payload.contentKind : null,
        contentKey: typeof payload.contentKey === "string" ? payload.contentKey : null,
      },
    });
    return { handled: true, status: result.status, messageId: result.messageId ?? null };
  });
}
