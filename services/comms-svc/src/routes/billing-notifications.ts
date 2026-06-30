/**
 * Internal delivery endpoint for billing-svc's notification outbox.
 *
 *   POST /api/comms/internal/billing-notification
 *
 * Consumes the durable outbox events (parent upgrade email + in-app
 * notification; enterprise sales-lead notify/confirm) and delivers them.
 * Auth is the shared internal key, matching the other internal routes.
 * Email is best-effort (skipped cleanly when the provider is unconfigured);
 * the in-app notification is always written so the parent dashboard surfaces
 * the request.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import { users, parentInAppNotifications } from "@aivo/db";
import { sendEmail, isConfigured } from "../lib/postmark.js";
import { emitCommsAudit } from "../lib/audit.js";

const logger = createLogger("comms-svc:billing-notifications");

/**
 * In production the shared internal key MUST be configured. If it is unset,
 * `authorized()` rejects every internal call (fail-closed) — which silently
 * strands the billing → comms upgrade email/notification outbox: billing-svc
 * just 401s, backs off, and parents never hear about the request. We surface
 * the misconfiguration as a loud boot failure instead, mirroring
 * `assertEmailConfiguredInProd()` in notifications.ts, so a bad deploy is fixed
 * before it can drop a single parent email.
 */
export function assertInternalKeyConfiguredInProd(): void {
  if (process.env.NODE_ENV === "production" && !process.env.INTERNAL_SERVICE_KEY) {
    throw new Error(
      "INTERNAL_SERVICE_KEY is required in production — refusing to start the comms-svc billing-notification route with a fail-closed key that would silently drop parent upgrade emails",
    );
  }
}

export function authorized(request: Pick<FastifyRequest, "headers">): boolean {
  const key = request.headers["x-internal-key"];
  const expected =
    process.env.INTERNAL_SERVICE_KEY ||
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-key");
  if (!expected) {
    // Reached only if the boot assertion was bypassed. Log loudly so a 401
    // storm is never mistaken for "wrong caller" during incident triage.
    logger.error(
      "INTERNAL_SERVICE_KEY is not configured — rejecting internal billing-notification; parent upgrade emails/notifications will not be delivered until it is set",
    );
    return false;
  }
  return typeof key === "string" && key === expected;
}

function learnerIdFromDeepLink(deepLink: unknown): string | null {
  if (typeof deepLink !== "string") return null;
  const m = deepLink.match(/[?&]learnerId=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function registerBillingNotificationRoutes(app: FastifyInstance, db: any): void {
  assertInternalKeyConfiguredInProd();
  app.post(
    "/api/comms/internal/billing-notification",
    async (request: FastifyRequest, reply: FastifyReply) => {
      if (!authorized(request)) return reply.status(401).send({ error: "Unauthorized" });
      const { eventType, payload } = (request.body as any) || {};
      if (!eventType) return reply.code(400).send({ error: "eventType required" });
      const p = (payload ?? {}) as Record<string, any>;
      try {
        if (eventType === "parent.upgrade_email_enqueued") {
          await handleParentUpgrade(db, p);
        } else if (eventType === "parent.subscription_confirmation") {
          await handleSubscriptionConfirmation(db, p);
        } else if (eventType === "enterprise.lead_notify_sales") {
          await handleSalesNotify(p);
        } else if (eventType === "enterprise.lead_confirm_requester") {
          await handleSalesConfirm(p);
        } else {
          logger.warn({ eventType }, "unknown billing notification eventType");
        }
        await emitCommsAudit({
          db,
          request,
          eventType: "BILLING_NOTIFICATION_DELIVERED",
          tenantId: null,
          userId: typeof p.userId === "string" ? p.userId : typeof p.parentUserId === "string" ? p.parentUserId : null,
          details: { billingEventType: eventType },
        });
        return { ok: true };
      } catch (err: any) {
        logger.error({ err: err?.message ?? String(err), eventType }, "billing notification failed");
        return reply.code(500).send({ error: "Failed to process billing notification" });
      }
    },
  );
}

async function handleParentUpgrade(db: any, p: Record<string, any>): Promise<void> {
  const parentId = typeof p.parentUserId === "string" ? p.parentUserId : null;
  if (!parentId) {
    // Nothing we can deliver without a parent to address. Logged so an
    // upstream payload regression doesn't silently swallow the notification.
    logger.warn("parent upgrade notification skipped — payload is missing parentUserId");
    return;
  }
  const learnerName = String(p.learnerFirstName ?? "Your child");
  const requested = p.requestedSubject || p.requestedTutor || "more learning";
  const recommended = p.recommendedPlan ? ` We suggest the ${p.recommendedPlan} plan.` : "";
  const title = `${learnerName} asked to unlock ${requested}`;
  const body = `${learnerName} ${String(p.reasonText ?? "would like to do more on AIVO")}.${recommended}`;
  const link = typeof p.deepLink === "string" ? p.deepLink : null;

  // In-app notification for the parent dashboard (always written when we
  // know the parent).
  if (parentId) {
    try {
      await db.insert(parentInAppNotifications).values({
        parentId,
        learnerId: learnerIdFromDeepLink(link),
        category: "reminders",
        template: "parent_upgrade_request",
        title: title.slice(0, 255),
        body: body.slice(0, 4000),
        link: link ? link.slice(0, 1024) : null,
      });
    } catch (err: any) {
      logger.warn({ err: err?.message ?? String(err), parentId }, "in-app upgrade notification failed");
    }
  }

  // Email the parent (best-effort). Every skip is logged so a "the parent
  // never got the email" report is diagnosable instead of vanishing silently
  // (the in-app notification above is still surfaced on the dashboard).
  if (!isConfigured()) {
    // In production comms-svc refuses to boot without Postmark
    // (assertEmailConfiguredInProd), so this only fires in dev/test.
    logger.warn({ parentId }, "parent upgrade email skipped — email provider not configured");
    return;
  }
  const [parent] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, parentId))
    .limit(1);
  if (!parent?.email) {
    logger.warn(
      { parentId },
      "parent upgrade email skipped — parent user not found or has no email address on file",
    );
    return;
  }

  const comparison = Array.isArray(p.planComparison)
    ? p.planComparison
        .map((c: any) => `<li><strong>${esc(c.name)}</strong> — ${esc(c.price)}</li>`)
        .join("")
    : "";
  const cta = link ? `<p><a href="${esc(link)}">Review and upgrade ${esc(learnerName)}'s plan</a></p>` : "";
  const html = `
    <p>Hi ${esc(parent.name ?? "there")},</p>
    <p>${esc(body)}</p>
    ${comparison ? `<ul>${comparison}</ul>` : ""}
    ${cta}
    <p>You're receiving this because ${esc(learnerName)} asked a grown-up to upgrade on AIVO.</p>`;
  const text = `${body}\n\n${link ? `Review and upgrade: ${link}` : ""}`;
  await sendEmail({
    to: parent.email,
    subject: title,
    htmlBody: html,
    textBody: text,
    tag: "parent_upgrade_request",
  });
  logger.info({ parentId, tag: "parent_upgrade_request" }, "parent upgrade email enqueued to outbox");
}

/**
 * §9 — parent subscription confirmation. Resolves the account owner's email
 * from `userId`, writes an in-app notification, and sends the confirmation
 * email via the durable email outbox. Every skip path is logged so a "the
 * parent never got the confirmation" report is diagnosable rather than silent
 * (this is the exact failure mode the §9 bug exhibited). Email idempotency is
 * carried through to the email outbox via a dedupeKey so retries never
 * duplicate the message.
 */
async function handleSubscriptionConfirmation(db: any, p: Record<string, any>): Promise<void> {
  const userId = typeof p.userId === "string" ? p.userId : null;
  if (!userId) {
    logger.warn("subscription confirmation skipped — payload is missing userId");
    return;
  }
  const planLabel = String(p.planLabel ?? "AIVO");
  const subId = typeof p.stripeSubscriptionId === "string" ? p.stripeSubscriptionId : null;
  const manageLink = typeof p.manageBillingLink === "string" ? p.manageBillingLink : null;
  const startLink = typeof p.deepLink === "string" ? p.deepLink : null;
  const title = `Your AIVO ${planLabel} subscription is active`;
  const body = `Your AIVO ${planLabel} subscription is active. You can now set up your learners and start their personalized learning.`;

  const [user] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  // In-app notification for the parent dashboard (always written when we know
  // the owner), independent of email-provider availability.
  try {
    await db.insert(parentInAppNotifications).values({
      parentId: userId,
      learnerId: null,
      category: "reminders",
      template: "subscription_confirmation",
      title: title.slice(0, 255),
      body: body.slice(0, 4000),
      link: startLink ? startLink.slice(0, 1024) : null,
    });
  } catch (err: any) {
    logger.warn(
      { err: err?.message ?? String(err), userId },
      "in-app subscription confirmation failed",
    );
  }

  if (!isConfigured()) {
    // In production comms-svc refuses to boot without Postmark, so this only
    // fires in dev/test — logged so the skip is never mistaken for a drop.
    logger.warn({ userId }, "subscription confirmation email skipped — email provider not configured");
    return;
  }
  if (!user?.email) {
    logger.warn(
      { userId },
      "subscription confirmation email skipped — user not found or has no email on file",
    );
    return;
  }

  const cta = startLink
    ? `<p><a href="${esc(startLink)}">Set up your learners</a></p>`
    : "";
  const manage = manageLink
    ? `<p style="color:#64748b;font-size:13px">Manage your subscription anytime: <a href="${esc(manageLink)}">${esc(manageLink)}</a></p>`
    : "";
  const html = `
    <p>Hi ${esc(user.name ?? "there")},</p>
    <p>${esc(body)}</p>
    ${cta}
    ${manage}
    <p>Welcome to AIVO!</p>`;
  const text = `${body}\n\n${startLink ? `Set up your learners: ${startLink}\n` : ""}${manageLink ? `Manage your subscription: ${manageLink}` : ""}`;
  await sendEmail({
    to: user.email,
    subject: title,
    htmlBody: html,
    textBody: text,
    tag: "subscription_confirmation",
    dedupeKey: subId ? `subscription_confirmation:${subId}` : undefined,
  });
  logger.info({ userId, tag: "subscription_confirmation" }, "subscription confirmation email enqueued to outbox");
}

async function handleSalesNotify(p: Record<string, any>): Promise<void> {
  const salesTo = process.env.SALES_EMAIL;
  if (!isConfigured() || !salesTo) return;
  const org = esc(String(p.organization ?? "Unknown org"));
  const html = `<p>New enterprise lead.</p><ul><li>Organization: ${org}</li><li>Email: ${esc(String(p.email ?? ""))}</li><li>District: ${esc(String(p.district ?? "—"))}</li></ul>`;
  await sendEmail({
    to: salesTo,
    subject: `New enterprise lead: ${String(p.organization ?? "")}`,
    htmlBody: html,
    textBody: `New enterprise lead: ${p.organization} (${p.email})`,
    tag: "enterprise_lead_sales",
  });
}

async function handleSalesConfirm(p: Record<string, any>): Promise<void> {
  const to = typeof p.email === "string" ? p.email : null;
  if (!isConfigured() || !to) return;
  await sendEmail({
    to,
    subject: "Thanks for contacting AIVO Sales",
    htmlBody: `<p>Thanks for your interest in AIVO for ${esc(String(p.organization ?? "your organization"))}. Our team will reach out shortly.</p>`,
    textBody: `Thanks for your interest in AIVO. Our team will reach out shortly.`,
    tag: "enterprise_lead_confirm",
  });
}

function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
