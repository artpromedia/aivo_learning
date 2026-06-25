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

const logger = createLogger("comms-svc:billing-notifications");

function authorized(request: FastifyRequest): boolean {
  const key = request.headers["x-internal-key"];
  const expected =
    process.env.INTERNAL_SERVICE_KEY ||
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-key");
  return typeof key === "string" && !!expected && key === expected;
}

function learnerIdFromDeepLink(deepLink: unknown): string | null {
  if (typeof deepLink !== "string") return null;
  const m = deepLink.match(/[?&]learnerId=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function registerBillingNotificationRoutes(app: FastifyInstance, db: any): void {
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
        } else if (eventType === "enterprise.lead_notify_sales") {
          await handleSalesNotify(p);
        } else if (eventType === "enterprise.lead_confirm_requester") {
          await handleSalesConfirm(p);
        } else {
          logger.warn({ eventType }, "unknown billing notification eventType");
        }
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

  // Email the parent (best-effort).
  if (!isConfigured() || !parentId) return;
  const [parent] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, parentId))
    .limit(1);
  if (!parent?.email) return;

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
