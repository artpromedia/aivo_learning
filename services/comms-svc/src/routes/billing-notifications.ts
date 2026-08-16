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
import { matchesInternalServiceToken } from "@aivo/security";
import { users, parentInAppNotifications } from "@aivo/db";
import { sendEmail } from "../lib/postmark.js";
import { isEmailConfigured as isConfigured } from "../lib/email-dispatch.js";
import { emitCommsAudit } from "../lib/audit.js";
import { renderTemplate, formatDateLong } from "../lib/templates.js";
import { insertParentInAppNotificationOnce } from "../lib/in-app-notifications.js";
import { pushToUser } from "../lib/device-tokens.js";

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
  // Shared internal-service credential: the platform matcher accepts both
  // the INTERNAL_SERVICE_TOKEN and INTERNAL_SERVICE_KEY env names (the
  // name drift that used to 401 senders configured with only one of them).
  const ok = matchesInternalServiceToken(request.headers["x-internal-key"]);
  if (!ok && process.env.NODE_ENV === "production" && !process.env.INTERNAL_SERVICE_KEY && !process.env.INTERNAL_SERVICE_TOKEN) {
    // Reached only if the boot assertion was bypassed. Log loudly so a 401
    // storm is never mistaken for "wrong caller" during incident triage.
    logger.error(
      "No internal service credential is configured — rejecting internal billing-notification; parent upgrade emails/notifications will not be delivered until INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY is set",
    );
  }
  return ok;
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
      const { eventType, payload, aggregateId } = (request.body as any) || {};
      if (!eventType) return reply.code(400).send({ error: "eventType required" });
      const p = (payload ?? {}) as Record<string, any>;
      try {
        if (eventType === "parent.upgrade_email_enqueued") {
          await handleParentUpgrade(db, p);
        } else if (eventType === "parent.subscription_confirmation") {
          await handleSubscriptionConfirmation(db, p);
        } else if (eventType in LIFECYCLE_SPECS) {
          await handleParentLifecycle(
            db,
            eventType,
            p,
            typeof aggregateId === "string" ? aggregateId : null,
          );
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
      // Device mirror (same chokepoint payload shape as pushToUser callers
      // everywhere else): upgrade requests previously reached the dashboard
      // but never the parent's phone.
      void pushToUser(db, parentId, {
        title: title.slice(0, 255),
        body: body.slice(0, 4000),
        data: {
          category: "reminders",
          template: "parent_upgrade_request",
          ...(link ? { link: link.slice(0, 1024) } : {}),
        },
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
 * carried through to the email outbox via a dedupeKey, and the in-app insert
 * is existence-guarded on the same key, so redeliveries never duplicate
 * either channel.
 *
 * Trials: when the payload carries `isTrial: true`, the parent gets the
 * trial-terms copy (30 days, no charge until `trialEndsAt`, auto-conversion,
 * how to cancel) instead of the paid "your subscription is active" copy.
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
  const isTrial = p.isTrial === true;

  const [user] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  // Trial variant renders through the branded template (subject "Your 30-day
  // AIVO {plan} trial has started" + trial terms); the non-trial copy below is
  // the original §9 confirmation, unchanged.
  const trial = isTrial
    ? renderTemplate("trial_started", {
        name: user?.name ?? "there",
        planLabel,
        trialEndsAt: p.trialEndsAt ?? null,
        manageBillingLink: manageLink ?? "#",
      })
    : null;
  const title = trial ? trial.subject : `Your AIVO ${planLabel} subscription is active`;
  const body = trial
    ? `Your 30-day AIVO ${planLabel} trial has started. Your card will not be charged until ${formatDateLong(p.trialEndsAt, "the trial ends")}; it converts to a paid plan automatically unless you cancel first.`
    : `Your AIVO ${planLabel} subscription is active. You can now set up your learners and start their personalized learning.`;

  // In-app notification for the parent dashboard (always written when we know
  // the owner), independent of email-provider availability. Guarded on the
  // subscription id so an outbox redelivery can't stack duplicates.
  try {
    await insertParentInAppNotificationOnce(db, {
      parentId: userId,
      learnerId: null,
      category: "reminders",
      template: trial ? "trial_started" : "subscription_confirmation",
      title,
      body,
      link: startLink,
      eventKey: `subscription_confirmation:${subId ?? userId}`,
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
  const html = trial
    ? trial.html
    : `
    <p>Hi ${esc(user.name ?? "there")},</p>
    <p>${esc(body)}</p>
    ${cta}
    ${manage}
    <p>Welcome to AIVO!</p>`;
  const text = trial
    ? trial.text
    : `${body}\n\n${startLink ? `Set up your learners: ${startLink}\n` : ""}${manageLink ? `Manage your subscription: ${manageLink}` : ""}`;
  await sendEmail({
    to: user.email,
    subject: title,
    htmlBody: html,
    textBody: text,
    tag: trial ? "trial_started" : "subscription_confirmation",
    dedupeKey: subId ? `subscription_confirmation:${subId}` : undefined,
  });
  logger.info(
    { userId, tag: trial ? "trial_started" : "subscription_confirmation" },
    "subscription confirmation email enqueued to outbox",
  );
}

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/**
 * Parent-facing subscription lifecycle events. Each spec provides:
 *   - `template`  — the templates.ts renderer id (doubles as the in-app
 *     `template` column and the email tag),
 *   - `eventKey`  — the event's stable natural key. It is BOTH the email
 *     outbox dedupeKey and the in-app existence guard, so an outbox
 *     redelivery collapses on both channels,
 *   - `data`      — template merge fields (the recipient name is added from
 *     the user row),
 *   - `inAppBody` — short dashboard copy (the email carries the full terms),
 *   - `link`      — the dashboard link for the in-app row.
 */
interface LifecycleSpec {
  template: string;
  eventKey: (p: Record<string, any>, aggregateId: string | null) => string;
  data: (p: Record<string, any>) => Record<string, unknown>;
  inAppBody: (p: Record<string, any>) => string;
  link: (p: Record<string, any>) => string | null;
  learnerId?: (p: Record<string, any>) => string | null;
}

const LIFECYCLE_SPECS: Record<string, LifecycleSpec> = {
  "parent.trial_converted": {
    template: "trial_converted",
    eventKey: (p, agg) => `trial_converted:${str(p.stripeSubscriptionId) ?? agg ?? "unknown"}`,
    data: (p) => ({
      planLabel: p.planLabel,
      currentPeriodEnd: p.currentPeriodEnd,
      manageBillingLink: p.manageBillingLink,
    }),
    inAppBody: (p) =>
      `Your AIVO ${p.planLabel ?? ""} subscription is now active — your trial ended and your first charge has been made. Next renewal ${formatDateLong(p.currentPeriodEnd, "on your next billing date")}.`,
    link: (p) => str(p.manageBillingLink) ?? str(p.deepLink),
  },
  "parent.payment_failed": {
    template: "payment_failed",
    eventKey: (p, agg) => `payment_failed:${str(p.invoiceId) ?? agg ?? "unknown"}`,
    data: (p) => ({
      planLabel: p.planLabel,
      amountDueCents: p.amountDueCents,
      currency: p.currency,
      hostedInvoiceUrl: p.hostedInvoiceUrl,
      manageBillingLink: p.manageBillingLink,
    }),
    inAppBody: () =>
      "We couldn't process your latest payment. Please update your payment method to keep your learners' tutors uninterrupted.",
    link: (p) => str(p.manageBillingLink) ?? str(p.hostedInvoiceUrl),
  },
  "parent.cancel_scheduled": {
    template: "cancel_scheduled",
    eventKey: (p, agg) =>
      `cancel_scheduled:${str(p.stripeSubscriptionId) ?? agg ?? "unknown"}:${str(p.effectiveAt) ?? "none"}`,
    data: (p) => ({
      planLabel: p.planLabel,
      effectiveAt: p.effectiveAt,
      wasTrialing: p.wasTrialing,
      manageBillingLink: p.manageBillingLink,
    }),
    inAppBody: (p) =>
      `Your cancellation is confirmed — you keep access until ${formatDateLong(p.effectiveAt, "the end of your billing period")}.${
        p.wasTrialing === true ? " You will not be charged." : ""
      } You can resume anytime before then.`,
    link: (p) => str(p.manageBillingLink),
  },
  "parent.subscription_ended": {
    template: "subscription_ended",
    eventKey: (p, agg) => `subscription_ended:${str(p.stripeSubscriptionId) ?? agg ?? "unknown"}`,
    data: (p) => ({
      planLabel: p.planLabel,
      wasTrialing: p.wasTrialing,
      upgradeLink: p.upgradeLink,
    }),
    inAppBody: (p) =>
      `Your AIVO ${p.planLabel ?? ""} subscription has ended. Your learners' data is preserved and your account continues on the Free plan (Sage + Nova, 60 minutes/week).`,
    link: (p) => str(p.upgradeLink) ?? str(p.manageBillingLink),
  },
  "parent.plan_changed": {
    template: "plan_changed",
    eventKey: (p, agg) =>
      `plan_changed:${str(p.stripeSubscriptionId) ?? agg ?? "unknown"}:${str(p.toPlan) ?? "unknown"}`,
    data: (p) => ({
      fromPlanLabel: p.fromPlanLabel,
      toPlanLabel: p.toPlanLabel,
      manageBillingLink: p.manageBillingLink,
    }),
    inAppBody: (p) =>
      `Your plan changed from ${p.fromPlanLabel ?? "your previous plan"} to ${p.toPlanLabel ?? "your new plan"}.`,
    link: (p) => str(p.manageBillingLink),
  },
  "parent.payment_method_added": {
    template: "payment_method_added",
    eventKey: (p, agg) => `pm_added:${agg ?? str(p.last4) ?? "unknown"}`,
    data: (p) => ({
      brand: p.brand,
      last4: p.last4,
      isTrialing: p.isTrialing,
      trialEndsAt: p.trialEndsAt,
      manageBillingLink: p.manageBillingLink,
    }),
    inAppBody: (p) =>
      `Your card${p.last4 ? ` ending in ${p.last4}` : ""} was saved.${
        p.isTrialing === true
          ? ` You will not be charged until ${formatDateLong(p.trialEndsAt, "your trial ends")}.`
          : ""
      }`,
    link: (p) => str(p.manageBillingLink),
  },
  "parent.free_activated": {
    template: "free_activated",
    eventKey: (p) => `free_activated:${str(p.tenantId) ?? "unknown"}:${str(p.userId) ?? "unknown"}`,
    data: (p) => ({
      includedTutors: p.includedTutors,
      weeklyMinutes: p.weeklyMinutes,
      weekResetDay: p.weekResetDay,
      upgradeLink: p.upgradeLink,
    }),
    inAppBody: (p) =>
      `Welcome to AIVO Free: Sage — English Language Arts and Nova — Mathematics, with ${Number(p.weeklyMinutes ?? 60)} minutes of tutor time per week (resets every ${p.weekResetDay ?? "Monday"}).`,
    link: (p) => str(p.upgradeLink),
  },
  "parent.quota_reached": {
    template: "quota_reached",
    eventKey: (p, agg) =>
      `quota_reached:${str(p.learnerId) ?? agg ?? "unknown"}:${str(p.usageWeek) ?? "unknown"}`,
    data: (p) => ({
      weeklyLimitMinutes: p.weeklyLimitMinutes,
      resetsAt: p.resetsAt,
      upgradeLink: p.upgradeLink,
    }),
    inAppBody: (p) =>
      `This week's ${Number(p.weeklyLimitMinutes ?? 60)} free tutor minutes are used up. Access resumes ${formatDateLong(p.resetsAt, "next Monday")} — or upgrade for unlimited time.`,
    link: (p) => str(p.upgradeLink),
    learnerId: (p) => str(p.learnerId),
  },
};

/**
 * Shared delivery for the lifecycle family: resolve the parent, render the
 * branded template, write the (idempotent) in-app row, and enqueue the email
 * with the event's natural dedupeKey. Missing/unknown users are logged and
 * swallowed — a permanently-bad event must return 2xx so billing's outbox
 * never retries it forever.
 */
async function handleParentLifecycle(
  db: any,
  eventType: string,
  p: Record<string, any>,
  aggregateId: string | null,
): Promise<void> {
  const spec = LIFECYCLE_SPECS[eventType]!;
  const userId = typeof p.userId === "string" ? p.userId : null;
  if (!userId) {
    logger.warn({ eventType }, "billing lifecycle notification skipped — payload is missing userId");
    return;
  }

  const [user] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const rendered = renderTemplate(spec.template, { name: user?.name ?? "there", ...spec.data(p) });
  const eventKey = spec.eventKey(p, aggregateId);

  // In-app notification first (independent of email-provider availability),
  // existence-guarded on the event key so a redelivered outbox event can't
  // duplicate the dashboard notification.
  try {
    await insertParentInAppNotificationOnce(db, {
      parentId: userId,
      learnerId: spec.learnerId?.(p) ?? null,
      category: "billing",
      template: spec.template,
      title: rendered.subject,
      body: spec.inAppBody(p),
      link: spec.link(p),
      eventKey,
    });
  } catch (err: any) {
    logger.warn(
      { err: err?.message ?? String(err), userId, eventType },
      "in-app billing lifecycle notification failed",
    );
  }

  if (!isConfigured()) {
    // Dev/test only — production refuses to boot without Postmark.
    logger.warn({ userId, eventType }, "billing lifecycle email skipped — email provider not configured");
    return;
  }
  if (!user?.email) {
    logger.warn(
      { userId, eventType },
      "billing lifecycle email skipped — user not found or has no email on file",
    );
    return;
  }

  await sendEmail({
    to: user.email,
    subject: rendered.subject,
    htmlBody: rendered.html,
    textBody: rendered.text,
    tag: spec.template,
    dedupeKey: eventKey,
  });
  logger.info({ userId, tag: spec.template }, "billing lifecycle email enqueued to outbox");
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
