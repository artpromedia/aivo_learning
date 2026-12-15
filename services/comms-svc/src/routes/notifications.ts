import { eq } from "drizzle-orm";
import { validNotificationPreferences } from "../lib/notification-preferences.js";
import { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { verifyJWT, matchesInternalServiceToken } from "@aivo/security";
import { resolveCommsInternalCaller } from "../lib/internal-caller.js";
import { sendEmail, sendTemplateEmail, sendBatchEmails, isConfigured as isPostmarkConfigured } from "../lib/postmark.js";
// Route-level availability is provider-agnostic: any configured provider
// (Postmark and/or SendGrid) keeps the email endpoints in service.
import {
  isEmailConfigured as isConfigured,
  primaryEmailProvider,
  configuredEmailProviders,
} from "../lib/email-dispatch.js";
import { isSendgridConfigured } from "../providers/sendgrid.js";
import { enqueueEmail, getOutboxCounts, isVerifyEmailDedupeKey, isSensitiveEmailTemplate } from "../lib/email-outbox.js";
import { renderTemplate, isKnownTemplate, AVAILABLE_TEMPLATES, curriculumUpdateModel, curriculumUpdateRequestError } from "../lib/templates.js";
import { withUnsubscribeLink } from "../lib/unsubscribe.js";
import { createLogger } from "@aivo/observability";
import { enforceRateLimitResilient } from "@aivo/rate-limit";
import { emitCommsAudit } from "../lib/audit.js";
import { auditTenantOfUser, isParentInAdminTenant, resolveUserScope } from "../lib/user-scope.js";
import { pageOps } from "../lib/ops-pager.js";
import { hashAddress } from "../lib/address-hash.js";
import { insertParentInAppNotificationOnce } from "../lib/in-app-notifications.js";
import { resolveNotificationDestination } from "../lib/notification-destination.js";
import { isSmsConfigured } from "../providers/sms-router.js";
import { safetyModeratorEmail } from "../lib/safety-moderator.js";
import { safetyQueueStore } from "../lib/safety-queue.js";
import { moderatorPageDedupeKey, speechBuddySafetyMessage } from "../lib/safety-hard-flag.js";
import { recordSafetyAlert, resolveSafetyContacts, routeSafetyFlag } from "../lib/safety-routing.js";
import {
  CHANNELS,
  isChannelAllowedForTenant,
  snapshotChannelStatus,
  type ChannelDisabledResult,
  type ChannelSkipReason,
} from "../lib/channels.js";
import {
  registerDeviceToken,
  deleteDeviceToken,
  pushToUser,
} from "../lib/device-tokens.js";
import {
  sendNotificationSchema,
  sendEmailSchema,
  sendBatchEmailSchema,
  sendPushSchema,
  registerDeviceSchema,
  deleteDeviceSchema,
  getPreferencesSchema,
  updatePreferencesSchema,
  listTemplatesSchema,
  internalMfaCodeSchema,
  internalInAppNotifySchema,
  internalIepNotifySchema,
  internalTeamInviteSchema,
  internalCurriculumUpdateSchema,
  internalPasswordResetSchema,
  internalVerifyEmailSchema,
  internalDistrictAdminInviteSchema,
  internalParentInviteSchema,
  internalTrialEndingSchema,
  internalRenewalReminderSchema,
  internalSchoolAdminInviteSchema,
  internalTeacherInviteSchema,
  internalStaffCredentialsSchema,
  internalTeacherInviteParentSchema,
  internalContributionNudgeSchema,
  internalInviteExpiryWarningSchema,
  internalInviteRequestNewSchema,
  internalBrainChangeReminderSchema,
  internalContributionAcknowledgedSchema,
  internalAdminAlertSchema,
  internalSpeechBuddySafetySchema,
  internalBillingAlertSchema,
  internalNewsletterConfirmSchema,
  internalStatusNotificationSchema,
  internalSupportAckSchema,
  internalMfaRecoveryUsedSchema,
  internalOpsAlertSchema,
  listInAppNotificationsSchema,
  markInAppNotificationsReadSchema,
  publicContactSchema,
  publicDemoRequestSchema,
  publicPartnerEnquirySchema,
  publicNewsletterSchema,
  commsStatusSchema,
} from "./schemas.js";

const logger = createLogger("comms-svc:notifications");

/**
 * E2E-11 (LJ-D1): the placement-consent reminder recommendation-svc sends at
 * 24 h and at 72 h. The two stages are 48 h apart, so a 20 h digest lets both
 * through and still answers a retried or repeated send of one stage with
 * "suppressed".
 */
export const PLACEMENT_REMINDER_STAGES = ["24h", "72h"] as const;
export type PlacementReminderStage = (typeof PLACEMENT_REMINDER_STAGES)[number];
export const PLACEMENT_REMINDER_DIGEST_MS = 20 * 60 * 60 * 1000;

function parsePlacementReminder(
  value: unknown,
): { stage: PlacementReminderStage; servedLevel: string | null } | null {
  if (!value || typeof value !== "object") return null;
  const { stage, servedLevel } = value as { stage?: unknown; servedLevel?: unknown };
  if (!(PLACEMENT_REMINDER_STAGES as readonly unknown[]).includes(stage)) return null;
  // A grade band is "K" or a number up to 12. Anything else is not echoed to a parent.
  const level = typeof servedLevel === "string" && /^(K|[1-9]|1[0-2])$/.test(servedLevel) ? servedLevel : null;
  return { stage: stage as PlacementReminderStage, servedLevel: level };
}

/** What a parent is told lessons use while the placement card is unanswered. */
export function placementInUseSentence(servedLevel: string | null): string {
  if (servedLevel === "K") return "Lessons keep using kindergarten level until you decide.";
  if (servedLevel) return `Lessons keep using grade ${servedLevel} until you decide.`;
  return "Lessons keep using the current level until you decide.";
}

async function requireAuth(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function requireAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    if (!["PLATFORM_ADMIN", "DISTRICT_ADMIN"].includes(payload.role as string)) {
      return reply.status(403).send({ error: "Admin access required" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

/**
 * Gate for the routes keyed on `:userId` (notification preferences, the
 * mobile inbox alias): the user themself, a PLATFORM_ADMIN, or a
 * DISTRICT_ADMIN of the target user's own tenant (lib/user-scope.ts). Every
 * other caller gets the route's existing 403. An unknown user is answered
 * exactly like one in another tenant, so the route never tells a district
 * admin whether an id outside their tenant exists.
 *
 * Owner accepted the recommended defaults on 2026-11-15:
 *
 *   - O27: a same-tenant DISTRICT_ADMIN is refused (the same 403) a
 *     parent's preferences (read or change) and a parent's inbox; a
 *     parent's inbox problem goes to platform support under X27. A district
 *     admin's access to a non-parent user of their own tenant is unchanged.
 *   - X27: a PLATFORM_ADMIN reading ANOTHER user's preferences or inbox
 *     must state an audited need-to-know reason in `x-support-reason` (the
 *     header tutor-svc, iep-svc and recommendation-svc read). Without one:
 *     403 `admin_requires_reason`. With one: a COMMS_SUPPORT_ACCESS_READ
 *     audit row is appended BEFORE anything is served; if that write fails
 *     the read is refused (503 `support_access_audit_failed`), so no
 *     support read goes unrecorded. A PLATFORM_ADMIN's preference change is
 *     not a read and keeps its NOTIFICATION_PREFERENCE_UPDATED row naming
 *     the admin. SUPPORT and every other role stay refused, as before.
 */
async function requireSelfOrScopedAdmin(
  db: any,
  request: any,
  caller: any,
  userId: unknown,
  reply: any,
  deniedError: string,
  access: { op: "read" | "write"; resource: "notification_preferences" | "in_app_inbox" },
): Promise<boolean> {
  if ((await resolveUserScope(db, caller, userId, { allowSelf: true })) !== "allowed") {
    reply.status(403).send({ error: deniedError });
    return false;
  }
  const self = typeof caller?.sub === "string" && caller.sub.length > 0 && caller.sub === userId;
  if (self) return true;
  if (caller?.role === "DISTRICT_ADMIN") {
    if (await isParentInAdminTenant(db, caller, userId)) {
      reply.status(403).send({ error: deniedError });
      return false;
    }
    return true;
  }
  if (caller?.role === "PLATFORM_ADMIN" && access.op === "read") {
    const supportReason = supportReasonFrom(request);
    if (!supportReason) {
      reply.status(403).send({ error: deniedError, code: "admin_requires_reason" });
      return false;
    }
    const written = await emitCommsAudit({
      db,
      request,
      eventType: "COMMS_SUPPORT_ACCESS_READ",
      // X28: filed under the affected user's tenant, read from `users`.
      tenantId: await auditTenantOfUser(db, userId, caller),
      userId: userId as string,
      details: {
        resource: access.resource,
        route: request.routeOptions?.url ?? null,
        supportReason,
        actorId: caller.sub ?? null,
        actorRole: caller.role,
      },
    });
    if (!written) {
      reply.status(503).send({ error: "support_access_audit_failed", code: "support_access_audit_failed" });
      return false;
    }
  }
  return true;
}

/**
 * The audited need-to-know reason a support read states (`x-support-reason`,
 * the platform-wide drilldown convention; tutor-svc lib/scope.ts). The
 * console sends it percent-encoded UTF-8 (apps/platform-admin
 * encodeSupportReason); it is decoded here, trimmed and capped at 500
 * characters. Blank or absent is no reason.
 */
function supportReasonFrom(request: any): string | undefined {
  const header = request?.headers?.["x-support-reason"];
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== "string") return undefined;
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    /* not percent-encoded: keep it as sent */
  }
  const trimmed = value.trim().slice(0, 500);
  return trimmed.length > 0 ? trimmed : undefined;
}

type RelayCaller =
  | { kind: "internal" }
  | { kind: "platform_admin"; sub: string; tenantId: string | null };

/**
 * /api/comms/send and /api/comms/email accept an arbitrary recipient, so
 * only a service holding the internal key or a PLATFORM_ADMIN may call them.
 * Every other caller, authenticated or not, gets the same 403.
 */
async function requireRelayCaller(req: any, reply: any) {
  if (matchesInternalServiceToken(req.headers["x-internal-key"])) {
    req.relayCaller = { kind: "internal" } satisfies RelayCaller;
    return;
  }
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    try {
      const payload: any = await verifyJWT(auth.slice(7));
      if (payload?.role === "PLATFORM_ADMIN" && typeof payload.sub === "string") {
        req.user = payload;
        req.relayCaller = {
          kind: "platform_admin",
          sub: payload.sub,
          tenantId: (payload.tenantId as string | undefined) ?? null,
        } satisfies RelayCaller;
        return;
      }
    } catch {
      /* invalid token: same answer as a wrong role */
    }
  }
  return reply.code(403).send({ error: "forbidden" });
}

type BatchCaller =
  | { kind: "internal" }
  | { kind: "platform_admin" | "district_admin"; sub: string; tenantId: string | null };

/** /api/comms/email/batch: the internal key, a PLATFORM_ADMIN, or a DISTRICT_ADMIN (recipients scoped later). */
async function requireBatchCaller(req: any, reply: any) {
  if (matchesInternalServiceToken(req.headers["x-internal-key"])) {
    req.batchCaller = { kind: "internal" } satisfies BatchCaller;
    return;
  }
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    try {
      const payload: any = await verifyJWT(auth.slice(7));
      const kind =
        payload?.role === "PLATFORM_ADMIN" ? "platform_admin" : payload?.role === "DISTRICT_ADMIN" ? "district_admin" : null;
      if (kind && typeof payload.sub === "string") {
        req.user = payload;
        req.batchCaller = {
          kind,
          sub: payload.sub,
          tenantId: (payload.tenantId as string | undefined) ?? null,
        } satisfies BatchCaller;
        return;
      }
    } catch {
      /* invalid token: same answer as a wrong role */
    }
  }
  return reply.code(403).send({ error: "forbidden" });
}

const RELAY_RATE = {
  internal: { burst: 600, windowSeconds: 60 },
  platform_admin: { burst: 30, windowSeconds: 60 },
} as const;
// Per request (each up to 500 recipients).
const BATCH_RATE = {
  internal: { burst: 60, windowSeconds: 60 },
  platform_admin: { burst: 10, windowSeconds: 3600 },
  district_admin: { burst: 5, windowSeconds: 3600 },
} as const;
const PUSH_RATE = { burst: 60, windowSeconds: 60 } as const;
const MFA_RECOVERY_NOTICE_RATE = { burst: 10, windowSeconds: 3600 } as const;
// Per source service; status-page-svc already cools down per alerting service.
const OPS_ALERT_RATE = { burst: 30, windowSeconds: 3600 } as const;
// Per recipient, so a looping or abused intake cannot flood one inbox.
const SUPPORT_ACK_RATE = { caller: { burst: 300, windowSeconds: 60 }, recipient: { burst: 5, windowSeconds: 3600 } } as const;

// One address, no display name, no list: Postmark and SendGrid both accept a
// comma-separated To, which would turn one request into a bulk send.
const SINGLE_ADDRESS_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
function isSingleAddress(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && SINGLE_ADDRESS_RE.test(value);
}

async function relayRateLimit(db: any, scope: string, subject: string, limits: { burst: number; windowSeconds: number }, reply: any): Promise<boolean> {
  return enforceRateLimitResilient(db, { scope, subject, ...limits }, reply, {
    onDegraded: (err) => logger.warn({ scope, err: (err as Error)?.message }, "comms rate limiter degraded to process-local bucket"),
  });
}

// In production, a working transactional-email provider is mandatory for the
// 16 /internal/* email routes: silently returning {status:'dev_mode'} for MFA
// codes, password-reset links, email verifications, and IEP notifications
// would be a security and compliance fail-open. Throwing here forces a deploy
// to fix the configuration before traffic is accepted. Additionally, a
// declared EMAIL_PROVIDER_PRIMARY whose credential is missing is a
// misconfiguration, not a silent fall-through to the other provider.
function assertEmailConfiguredInProd(): void {
  if (process.env.NODE_ENV !== "production") return;
  if (!isConfigured()) {
    throw new Error(
      "no transactional email provider configured — set POSTMARK_API_TOKEN and/or SENDGRID_API_KEY; refusing to start comms-svc with email fail-open",
    );
  }
  const primary = primaryEmailProvider();
  if (!configuredEmailProviders().includes(primary)) {
    throw new Error(
      `EMAIL_PROVIDER_PRIMARY=${primary} but that provider's credential is not configured — fix the secret or the setting`,
    );
  }
}

// Per-route helper: in production this is reached only if Postmark was
// configured at boot and later returned unconfigured (no path today),
// but we still 503 rather than the legacy `{status:'dev_mode'}` so a
// regressing deploy cannot silently swallow MFA codes / reset links.
function emailProviderUnconfigured(reply: any): any {
  if (process.env.NODE_ENV === "production") {
    return reply.code(503).send({ error: "email_provider_unconfigured" });
  }
  return null;
}

export function registerNotificationRoutes(app: FastifyInstance, db: any) {
  const fixtureModeEnabled = () =>
    process.env.COMMS_TEST_MODE === "1" &&
    process.env.NODE_ENV !== "production" &&
    Boolean(process.env.FIXTURE_AUTH_TOKEN);
  const fixtureAuthOk = (request: any) => {
    const expected = process.env.FIXTURE_AUTH_TOKEN;
    const presented = request.headers["x-fixture-auth"];
    if (!expected || typeof presented !== "string" || presented.length === 0) return false;
    const presentedDigest = crypto.createHash("sha256").update(presented).digest();
    const expectedDigest = crypto.createHash("sha256").update(expected).digest();
    return crypto.timingSafeEqual(presentedDigest, expectedDigest);
  };
  const fixtureGuard = (request: any, reply: any) => {
    if (!fixtureModeEnabled() || !fixtureAuthOk(request)) {
      void reply.code(404).send({ error: "Not found" });
      return false;
    }
    return true;
  };
  assertEmailConfiguredInProd();

  // Shared gate for the two arbitrary-recipient routes: rate limit per caller,
  // and hold PLATFORM_ADMIN callers to server-rendered, non-secret templates
  // (codes, reset and invite links only ever come from the internal routes).
  // Returns false when a reply has already been sent.
  async function guardRelayRequest(
    request: any,
    reply: any,
    body: { template?: unknown; data?: unknown; raw: Record<string, unknown> },
  ): Promise<{ caller: RelayCaller } | false> {
    const caller = request.relayCaller as RelayCaller;
    const subject = caller.kind === "internal" ? "internal" : `user:${caller.sub}`;
    if (!(await relayRateLimit(db, "comms:relay", subject, RELAY_RATE[caller.kind], reply))) return false;
    if (caller.kind === "platform_admin") {
      if (["htmlBody", "textBody", "subject"].some((k) => body.raw[k] !== undefined)) {
        reply.code(400).send({ error: "templates_only" });
        return false;
      }
      const template = body.template;
      if (!isKnownTemplate(template)) {
        reply.code(400).send({ error: "unknown_template" });
        return false;
      }
      if (isSensitiveEmailTemplate(template)) {
        reply.code(400).send({ error: "template_not_allowed" });
        return false;
      }
    }
    return { caller };
  }

  function relayAuditActor(caller: RelayCaller) {
    return caller.kind === "platform_admin"
      ? { tenantId: caller.tenantId, userId: caller.sub, actor: { kind: "platform_admin", id: caller.sub } }
      : { tenantId: null, userId: null, actor: { kind: "internal_service" } };
  }

  app.post(
    "/api/comms/send",
    { schema: sendNotificationSchema, preValidation: requireRelayCaller },
    async (request, reply) => {
      const body = (request.body as any) ?? {};
      const { channel, recipient, template, data } = body;
      if (!channel || !recipient || !template) {
        return reply.code(400).send({ error: "channel, recipient, and template required" });
      }
      const guard = await guardRelayRequest(request, reply, { template, data, raw: body });
      if (!guard) return reply;
      const actor = relayAuditActor(guard.caller);

      if (channel === "email") {
        if (!isSingleAddress(recipient)) {
          return reply.code(400).send({ error: "recipient must be a single email address" });
        }
        if (!isConfigured()) {
          return reply.code(503).send({ error: "Email service not configured" });
        }

        const rendered = renderTemplate(template, withUnsubscribeLink(template, recipient, data || {}));
        try {
          const result = await sendEmail({
            to: recipient,
            subject: rendered.subject,
            htmlBody: rendered.html,
            textBody: rendered.text,
            tag: template,
          });
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_SENT",
            tenantId: actor.tenantId,
            userId: actor.userId,
            resourceId: result.messageId ?? null,
            details: { channel, template, status: result.status, actor: actor.actor },
          });
          return reply.code(202).send({ status: result.status, messageId: result.messageId, channel, template });
        } catch (err: any) {
          logger.error({ err, template, recipientHash: hashAddress(recipient) }, "Failed to send email");
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_FAILED",
            tenantId: actor.tenantId,
            userId: actor.userId,
            details: { channel, template, error: err.message, actor: actor.actor },
          });
          return reply.code(500).send({ error: "Failed to send email", details: err.message });
        }
      }

      if (channel === "sms") {
        const tenantId = actor.tenantId;
        // First-class channel registry decides: configured? tenant-allowed?
        // Either failure mode returns a typed `channel_disabled` body and
        // emits NOTIFICATION_SKIPPED — never a silent stub success and
        // never a bare 503.
        const buildDisabled = async (
          reason: ChannelSkipReason,
          detail?: string,
        ): Promise<ChannelDisabledResult> => {
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_SKIPPED",
            tenantId,
            details: { channel, template, reason, ...(detail ? { detail } : {}) },
          });
          return {
            status: "channel_disabled",
            channel: CHANNELS.sms.id,
            reason,
            ...(detail ? { detail } : {}),
          };
        };
        if (!isSmsConfigured()) {
          return reply.code(200).send(await buildDisabled("provider_not_configured"));
        }
        if (!isChannelAllowedForTenant("sms", tenantId)) {
          return reply.code(200).send(await buildDisabled("tenant_opted_out"));
        }
        // There is no canonical, verified recipient phone binding in users.
        // Do not send to an arbitrary body number without recipient policy.
        await emitCommsAudit({ db, request, eventType: "NOTIFICATION_SKIPPED", tenantId, details: { channel, template, reason: "recipient_channel_binding_unavailable" } });
        return { status: "suppressed", channel: "sms", reason: "recipient_channel_binding_unavailable" };
      }

      if (channel === "push") {
        if (!/^[0-9a-f-]{36}$/i.test(recipient)) return reply.code(400).send({ error: "A registered recipient id is required" });
        // Only the internal key and PLATFORM_ADMIN reach this handler; both
        // may target any registered user.
        const { users } = await import("@aivo/db");
        const [target] = await db.select({ id: users.id, tenantId: users.tenantId }).from(users).where(eq(users.id, recipient));
        if (!target) return reply.code(403).send({ error: "Recipient access denied" });
        const rendered = renderTemplate(template, data || {});
        const delivery = await pushToUser(db, target.id, { title: rendered.subject, body: rendered.text, data: { ...data, category: template } });
        return { ...delivery, channel: "push" };
      }
      return reply.code(400).send({ error: "Unsupported notification channel" });
    },
  );

  app.post(
    "/api/comms/email",
    { schema: sendEmailSchema, preValidation: requireRelayCaller },
    async (request, reply) => {
      const body = (request.body as any) ?? {};
      const { to, subject, template, data, htmlBody, textBody } = body;
      if (!to || (!subject && !template)) {
        return reply.code(400).send({ error: "to and (subject or template) required" });
      }
      const guard = await guardRelayRequest(request, reply, { template, data, raw: body });
      if (!guard) return reply;
      const actor = relayAuditActor(guard.caller);
      if (!isSingleAddress(to)) {
        return reply.code(400).send({ error: "to must be a single email address" });
      }

      if (!isConfigured()) {
        return reply.code(503).send({ error: "Email service not configured" });
      }

      let finalSubject = subject;
      let finalHtml = htmlBody || "";
      let finalText = textBody || "";

      if (template) {
        const rendered = renderTemplate(template, withUnsubscribeLink(template, to, data || {}));
        finalSubject = finalSubject || rendered.subject;
        finalHtml = finalHtml || rendered.html;
        finalText = finalText || rendered.text;
      }

      try {
        const result = await sendEmail({
          to,
          subject: finalSubject,
          htmlBody: finalHtml,
          textBody: finalText,
          tag: template || "custom",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: actor.tenantId,
          userId: actor.userId,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: template || "custom", to, status: result.status, actor: actor.actor },
        });
        return reply.code(202).send({ status: result.status, messageId: result.messageId, to, subject: finalSubject });
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to), subject: finalSubject }, "Failed to send email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: actor.tenantId,
          userId: actor.userId,
          details: { channel: "email", template: template || "custom", to, error: err.message, actor: actor.actor },
        });
        return reply.code(500).send({ error: "Failed to send email", details: err.message });
      }
    },
  );

  // Same rule as /send and /email, for up to 500 recipients: the internal key
  // may send anything; admins send server-rendered, non-secret templates only;
  // a DISTRICT_ADMIN only to users of their own tenant (resolved here, never
  // trusted from the body). Rate limited per caller per request.
  app.post(
    "/api/comms/email/batch",
    { schema: sendBatchEmailSchema, preValidation: requireBatchCaller },
    async (request, reply) => {
      const caller = (request as any).batchCaller as BatchCaller;
      const { emails } = request.body as any;
      if (!Array.isArray(emails) || emails.length === 0) {
        return reply.code(400).send({ error: "emails array required" });
      }
      if (emails.length > 500) {
        return reply.code(400).send({ error: "Maximum 500 emails per batch" });
      }
      const subject = caller.kind === "internal" ? "internal" : `user:${caller.sub}`;
      if (!(await relayRateLimit(db, "comms:relay-batch", subject, BATCH_RATE[caller.kind], reply))) return reply;

      for (const [index, e] of emails.entries()) {
        if (!e || typeof e !== "object" || !isSingleAddress(e.to)) {
          return reply.code(400).send({ error: "each entry needs a single email address in to", index });
        }
        if (caller.kind === "internal") continue;
        if (["htmlBody", "textBody", "subject"].some((k) => e[k] !== undefined)) {
          return reply.code(400).send({ error: "templates_only", index });
        }
        if (!isKnownTemplate(e.template)) return reply.code(400).send({ error: "unknown_template", index });
        if (isSensitiveEmailTemplate(e.template)) return reply.code(400).send({ error: "template_not_allowed", index });
      }

      if (caller.kind === "district_admin") {
        const wanted = [...new Set(emails.map((e: any) => String(e.to).trim().toLowerCase()))];
        const { users, isTenantContextId, withTenantContext } = await import("@aivo/db");
        const { and, eq, inArray, sql } = await import("drizzle-orm");
        // X29: the recipient lookup runs in the admin's tenant context, so it
        // resolves under app_runtime (users has RLS); a tenantless admin (or a
        // tenant claim that is not a tenant id) matches nobody.
        const tenantId = caller.tenantId;
        const found: Array<{ email: string }> = isTenantContextId(tenantId)
          ? await withTenantContext(db, tenantId, (tx: any) =>
              tx
                .select({ email: users.email })
                .from(users)
                .where(and(eq(users.tenantId, tenantId), inArray(sql`lower(${users.email})`, wanted))),
            )
          : [];
        const inTenant = new Set(found.map((u: { email: string }) => u.email.toLowerCase()));
        if (wanted.some((addr) => !inTenant.has(addr))) {
          return reply.code(403).send({ error: "recipient_scope_denied" });
        }
      }

      if (!isConfigured()) {
        return reply.code(503).send({ error: "Email service not configured" });
      }

      const prepared = emails.map((e: any) => {
        if (e.template) {
          const rendered = renderTemplate(e.template, withUnsubscribeLink(e.template, e.to, e.data || {}));
          return {
            to: e.to,
            subject: e.subject || rendered.subject,
            htmlBody: rendered.html,
            textBody: rendered.text,
            tag: e.template,
          };
        }
        return { to: e.to, subject: e.subject, htmlBody: e.htmlBody, textBody: e.textBody };
      });

      const actor =
        caller.kind === "internal"
          ? { tenantId: null, userId: null, actor: { kind: "internal_service" } }
          : { tenantId: caller.tenantId, userId: caller.sub, actor: { kind: caller.kind, id: caller.sub } };
      try {
        const result = await sendBatchEmails(prepared);
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: actor.tenantId,
          userId: actor.userId,
          details: { channel: "email", template: "batch", batchSize: emails.length, actor: actor.actor, ...result },
        });
        return { status: "completed", ...result };
      } catch (err: any) {
        logger.error({ err }, "Failed to send batch emails");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: actor.tenantId,
          userId: actor.userId,
          details: { channel: "email", template: "batch", batchSize: emails.length, actor: actor.actor, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send batch emails", details: err.message });
      }
    },
  );

  app.post(
    "/api/comms/push",
    { schema: sendPushSchema, preHandler: requireAdmin },
    async (request, reply) => {
      const { userId, title, body, data } = request.body as any;
      if (!userId || !title) return reply.code(400).send({ error: "userId and title required" });

      const caller = (request as any).user;
      if (!(await relayRateLimit(db, "comms:push", `user:${caller?.sub ?? "unknown"}`, PUSH_RATE, reply))) return reply;

      // Cross-tenant scope check: DISTRICT_ADMIN may only push to users
      // within their own tenant; PLATFORM_ADMIN may target any tenant. A
      // tenantless district admin matches nobody (null === null is not scope).
      // Same rule as the :userId routes (lib/user-scope.ts), and no self
      // exemption (a push is an admin action, never "my own data"). X28: an
      // unknown user gets the same 403 as a user in another tenant; it used
      // to be a 404 decided before the tenant check, which let a district
      // admin of any tenant (or of none) tell existing user ids apart.
      const pushScope = await resolveUserScope(db, caller, userId, { allowSelf: false });
      if (pushScope !== "allowed") {
        return reply.code(403).send({ error: "Cross-tenant push not allowed" });
      }
      // X28: the audit row belongs to the affected user's tenant (read from
      // users, before anything is sent), not the tenant in the caller's token.
      const auditTenantId = await auditTenantOfUser(db, userId, caller);

      // Resolve the user's registered devices, fan out via the push-router,
      // and prune any tokens the provider reports as invalid. Previously this
      // returned a fake "queued" status without delivering anything.
      const delivery = await pushToUser(db, userId, { title, body, data });
      const sent = delivery.sent;
      const targets = { length: delivery.devices };
      await emitCommsAudit({
        db,
        request,
        eventType: delivery.status === "provider_accepted" ? "NOTIFICATION_SENT" : ["queued", "deferred"].includes(delivery.status) ? "NOTIFICATION_QUEUED" : delivery.status === "suppressed" ? "NOTIFICATION_SKIPPED" : "NOTIFICATION_FAILED",
        tenantId: auditTenantId,
        // `userId` is the user who was pushed to; the admin who sent it is
        // named in details (X28: the row used to name no actor).
        userId: userId,
        details: {
          actorId: typeof caller?.sub === "string" ? caller.sub : null,
          actorRole: caller?.role ?? null,
          channel: "push",
          template: "direct",
          devices: targets.length,
          sent,
          pruned: delivery.pruned,
          status: delivery.status,
          reason: delivery.reason,
        },
      });
      return delivery;
    },
  );

  // Register/refresh the caller's own push device token (mobile/web client
  // posts this on login + token refresh).
  app.post(
    "/api/comms/devices",
    { schema: registerDeviceSchema, preHandler: requireAuth },
    async (request, reply) => {
      const userId = (request as any).user?.sub as string | undefined;
      if (!userId) return reply.code(401).send({ error: "Missing user context" });
      const { token, kind, platform, topic } = request.body as any;
      await registerDeviceToken(db, { userId, token, kind, platform, topic });
      await emitCommsAudit({
        db,
        request,
        eventType: "PUSH_DEVICE_REGISTERED",
        tenantId: (request as any).user?.tenantId ?? null,
        userId,
        details: { kind, platform, topic: topic ?? null },
      });
      return { status: "registered" };
    },
  );

  // Unregister one of the caller's device tokens (logout / token rotation).
  app.delete(
    "/api/comms/devices/:token",
    { schema: deleteDeviceSchema, preHandler: requireAuth },
    async (request, reply) => {
      const userId = (request as any).user?.sub as string | undefined;
      if (!userId) return reply.code(401).send({ error: "Missing user context" });
      const { token } = request.params as { token: string };
      const removed = await deleteDeviceToken(db, userId, token);
      if (!removed) return reply.code(404).send({ error: "Token not found for this user" });
      await emitCommsAudit({
        db,
        request,
        eventType: "PUSH_DEVICE_UNREGISTERED",
        tenantId: (request as any).user?.tenantId ?? null,
        userId,
      });
      return { status: "unregistered" };
    },
  );

  app.get(
    "/api/comms/preferences/:userId",
    { schema: getPreferencesSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.params as any;
      const user = (request as any).user;
      if (!(await requireSelfOrScopedAdmin(db, request, user, userId, reply, "Access denied", { op: "read", resource: "notification_preferences" }))) return reply;
      const { parentNotificationPreferences } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const [row] = await db
        .select()
        .from(parentNotificationPreferences)
        .where(eq(parentNotificationPreferences.parentId, userId))
        .limit(1);
      const stored = (row?.prefs as Record<string, unknown>) ?? {};
      // Merge stored prefs over defaults so newly-added shape keys (e.g.
      // when SMS is later switched on) inherit a sensible default and the
      // client gets a complete envelope.
      const defaults = {
        email: { enabled: true, digest: "daily", marketing: false },
        push: { enabled: true, sessionReminders: true, progressUpdates: true },
        sms: { enabled: false, available: isSmsConfigured() },
      };
      return {
        ...stored,
        userId,
        quietHours: (stored as any).quietHours ?? { enabled: false },
        deliveryPolicy: { version: "notification-delivery/v1", maxPushPerDay: 12, minPushIntervalMinutes: 15, providerAcceptanceIsRead: false },
        email: { ...defaults.email, ...((stored as any).email ?? {}) },
        push: { ...defaults.push, ...((stored as any).push ?? {}) },
        sms: { ...defaults.sms, ...((stored as any).sms ?? {}), available: isSmsConfigured() },
      };
    },
  );

  app.put(
    "/api/comms/preferences/:userId",
    { schema: updatePreferencesSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.params as any;
      const user = (request as any).user;
      if (!(await requireSelfOrScopedAdmin(db, request, user, userId, reply, "Access denied", { op: "write", resource: "notification_preferences" }))) return reply;
      const prefs = (request.body as any) ?? {};
      if (!validNotificationPreferences(prefs)) return reply.code(400).send({ error: "Invalid notification preferences", code: "notification_preferences_invalid" });
      // X28: an admin's change is filed under the affected user's tenant
      // (read before the write), not the tenant in the admin's token. The
      // user's own change stays under their token's tenant.
      const auditTenantId = user?.sub === userId ? (user?.tenantId ?? null) : await auditTenantOfUser(db, userId, user);
      const { parentNotificationPreferences } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const existing = await db
        .select({ id: parentNotificationPreferences.id })
        .from(parentNotificationPreferences)
        .where(eq(parentNotificationPreferences.parentId, userId))
        .limit(1);
      if (existing.length === 0) {
        try {
          await db
            .insert(parentNotificationPreferences)
            .values({ parentId: userId, prefs, updatedAt: new Date() });
        } catch (e: any) {
          // Race: another writer inserted between SELECT and INSERT — fall
          // through to UPDATE.
          if (String(e?.code) !== "23505") throw e;
          await db
            .update(parentNotificationPreferences)
            .set({ prefs, updatedAt: new Date() })
            .where(eq(parentNotificationPreferences.parentId, userId));
        }
      } else {
        await db
          .update(parentNotificationPreferences)
          .set({ prefs, updatedAt: new Date() })
          .where(eq(parentNotificationPreferences.parentId, userId));
      }
      await emitCommsAudit({
        db,
        request,
        eventType: "NOTIFICATION_PREFERENCE_UPDATED",
        tenantId: auditTenantId,
        userId,
        // `userId` is the user whose preferences changed. When an admin made
        // the change for them, name the admin too, so the row cannot be read
        // as the user's own action.
        details: {
          keys: Object.keys(prefs),
          ...(user.sub !== userId ? { actorId: user.sub, actorRole: user.role } : {}),
        },
      });
      return { status: "updated", userId, preferences: prefs };
    },
  );

  app.get(
    "/api/comms/templates",
    { schema: listTemplatesSchema, preHandler: requireAuth },
    async () => {
      return { templates: AVAILABLE_TEMPLATES };
    },
  );

  // Help-center "we received your request" acknowledgement. The requester's
  // own address and form text are the inputs, so the route renders one fixed
  // template and dedupes per request id; a retried submit never mails twice.
  app.post(
    "/api/comms/internal/support-ack",
    {
      schema: internalSupportAckSchema,
      // Before body validation, so a caller without the key learns nothing
      // about the expected payload.
      preValidation: async (request, reply) => {
        if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
          return reply.status(401).send({ error: "Unauthorized" });
        }
      },
    },
    async (request, reply) => {
      const { to, requestId, name, subject } = (request.body as any) || {};
      if (!isSingleAddress(to)) {
        return reply.code(400).send({ error: "to must be a single email address" });
      }
      if (typeof requestId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(requestId)) {
        return reply.code(400).send({ error: "requestId required" });
      }
      if (!(await relayRateLimit(db, "comms:support-ack", "internal", SUPPORT_ACK_RATE.caller, reply))) return reply;
      if (!(await relayRateLimit(db, "comms:support-ack:recipient", hashAddress(to)!, SUPPORT_ACK_RATE.recipient, reply))) return reply;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to), requestId }, "Support acknowledgement requested but email not configured (dev mode)");
        return { status: "dev_mode" };
      }
      const templateModel = {
        requestId,
        name: typeof name === "string" && name.trim() ? name.trim().slice(0, 120) : "there",
        subject: typeof subject === "string" ? subject.trim().slice(0, 160) : "",
      };
      const rendered = renderTemplate("help_center_support_ack", templateModel);
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "help_center_support_ack",
          dedupeKey: `support-ack-${requestId}`,
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "help_center_support_ack", requestId, status: result.status },
        });
        return reply.code(202).send({ status: "queued", messageId: result.messageId });
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to), requestId }, "Failed to queue support acknowledgement email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "help_center_support_ack", requestId, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to queue support acknowledgement" });
      }
    },
  );

  // D18 Proposal 2 (Choice 10): outbound customer-visible support case reply.
  app.post(
    "/api/comms/internal/support-case-reply",
    {
      preValidation: async (request, reply) => {
        if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
          return reply.status(401).send({ error: "Unauthorized" });
        }
      },
    },
    async (request, reply) => {
      const { to, ticketId, caseNumber, subject, body } = (request.body as any) || {};
      if (!isSingleAddress(to)) {
        return reply.code(400).send({ error: "to must be a single email address" });
      }
      if (typeof body !== "string" || !body.trim()) {
        return reply.code(400).send({ error: "body required" });
      }
      if (!(await relayRateLimit(db, "comms:support-reply", "internal", SUPPORT_ACK_RATE.caller, reply))) return reply;
      if (!(await relayRateLimit(db, "comms:support-reply:recipient", hashAddress(to)!, SUPPORT_ACK_RATE.recipient, reply))) return reply;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        return reply.code(202).send({ status: "dev_mode" });
      }
      const safeCase = typeof caseNumber === "string" && caseNumber.trim() ? caseNumber.trim().slice(0, 40) : String(ticketId ?? "");
      const safeSubject = typeof subject === "string" && subject.trim()
        ? `Re: [${safeCase}] ${subject.trim().slice(0, 140)}`
        : `Update on your Aivo support case ${safeCase}`;
      const escapedBody = body
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>");
      try {
        const result = await sendEmail({
          to,
          subject: safeSubject,
          htmlBody: `<p>${escapedBody}</p>`,
          textBody: body,
          tag: "support_case_reply",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "support_case_reply", ticketId, caseNumber: safeCase, status: result.status },
        });
        return reply.code(202).send({ status: "queued", messageId: result.messageId });
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to), ticketId }, "Failed to queue support case reply email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "support_case_reply", ticketId, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to queue support case reply" });
      }
    },
  );

  app.post(
    "/api/comms/internal/mfa-code",
    { schema: internalMfaCodeSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, code, name } = request.body as any;
      if (!to || !code) {
        return reply.code(400).send({ error: "to and code required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to) }, "MFA code requested but email not configured, code logged for dev");
        return { status: "dev_mode", code };
      }
      try {
        const result = await sendTemplateEmail({
          to,
          templateAlias: "mfa_code",
          templateModel: { code, name: name || "there" },
          tag: "mfa_code",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "mfa_code", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send MFA code email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "mfa_code", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send MFA code" });
      }
    },
  );

  // Security notice from identity-svc when a backup (recovery) code completed
  // an MFA sign-in (services/identity-svc/src/routes/auth.ts). The payload is
  // { to, name, remaining }; the email carries no code or link.
  app.post(
    "/api/comms/internal/mfa-recovery-used",
    {
      schema: internalMfaRecoveryUsedSchema,
      preValidation: async (request, reply) => {
        if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
          return reply.status(401).send({ error: "Unauthorized" });
        }
      },
    },
    async (request, reply) => {
      const { to, name, remaining } = (request.body as any) || {};
      if (!isSingleAddress(to)) {
        return reply.code(400).send({ error: "to must be a single email address" });
      }
      if (!(await relayRateLimit(db, "comms:mfa-recovery-used:recipient", hashAddress(to)!, MFA_RECOVERY_NOTICE_RATE, reply))) return reply;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to) }, "Backup-code security notice requested but email not configured (dev mode)");
        return { status: "dev_mode" };
      }
      const templateModel = {
        name: typeof name === "string" && name.trim() ? name.trim().slice(0, 120) : "there",
        ...(Number.isInteger(remaining) && remaining >= 0 ? { remaining } : {}),
      };
      try {
        const result = await sendTemplateEmail({
          to,
          templateAlias: "mfa_recovery_used",
          templateModel,
          tag: "mfa_recovery_used",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "mfa_recovery_used", to, status: result.status },
        });
        return reply.code(202).send({ status: result.status, messageId: result.messageId });
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to queue backup-code security notice");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "mfa_recovery_used", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send security notice" });
      }
    },
  );

  // Operations alert (status-page-svc: a service failing health checks, an
  // ops-alerts outbox not draining). Payload { severity, title, message,
  // source }; the recipient is the on-call mailbox from env, never the body.
  app.post(
    "/api/comms/internal/ops-alert",
    {
      schema: internalOpsAlertSchema,
      preValidation: async (request, reply) => {
        if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
          return reply.status(401).send({ error: "Unauthorized" });
        }
      },
    },
    async (request, reply) => {
      const { severity, title, message, source } = (request.body as any) || {};
      const to = (process.env.OPS_ALERT_EMAIL || process.env.SUPPORT_EMAIL || "").trim();
      const level = typeof severity === "string" ? severity : "critical";
      const origin = typeof source === "string" && source ? source.slice(0, 64) : "unknown";
      const subject = `[AIVO Ops ${level.toUpperCase()}] ${String(title).slice(0, 200)}`;
      if (!(await relayRateLimit(db, "comms:ops-alert", origin, OPS_ALERT_RATE, reply))) return reply;
      if (!isSingleAddress(to)) {
        logger.error({ source: origin, title }, "ops alert has no recipient: set OPS_ALERT_EMAIL");
        if (process.env.NODE_ENV === "production") {
          return reply.code(503).send({ error: "ops_alert_recipient_unconfigured" });
        }
        return { status: "logged_only", subject };
      }
      const text = [
        `Severity: ${level}`,
        `Source: ${origin}`,
        `Time: ${new Date().toISOString()}`,
        "",
        String(message).slice(0, 2000),
      ].join("\n");
      const html = `<pre style="font-family:ui-monospace,monospace;font-size:13px;line-height:1.5">${text.replace(/[<>&]/g, (c) => (({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }) as any)[c])}</pre>`;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ source: origin, title }, "Ops alert (email not configured, logged to stdout)");
        return { status: "logged_only", subject };
      }
      try {
        const result = await sendEmail({ to, subject, htmlBody: html, textBody: text, tag: "ops_alert" });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "ops_alert", severity: level, source: origin, status: result.status },
        });
        return reply.code(202).send({ status: result.status, messageId: result.messageId });
      } catch (err: any) {
        logger.error({ err, source: origin }, "Failed to queue ops alert");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "ops_alert", severity: level, source: origin, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send ops alert" });
      }
    },
  );

  // ───────── IN-APP NOTIFICATIONS (parent dashboard) ─────────
  // Internal-only create endpoint: called by assessment-svc whenever an
  // IEP-related event fires AND the parent has `inApp: true` in their
  // preferences. The parent dashboard polls the list/unread endpoints
  // below to show an unread badge that decrements when items are viewed.
  app.post(
    "/api/comms/internal/in-app-notify",
    { schema: internalInAppNotifySchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { parentId, learnerId, category, template, title, body, link, eventKey, params } =
        (request.body as any) || {};
      if (!parentId || !category || !template || !title) {
        return reply
          .code(400)
          .send({ error: "parentId, category, template and title are required" });
      }
      // Localizable parameters (docs/onboarding/part-b-frontend-requests.md
      // item 1): a flat map of short strings, stored verbatim for clients
      // that recognize the template; anything else is dropped, never a 400 —
      // the title/body fallbacks keep working.
      const storedParams: Record<string, string> | null =
        params && typeof params === "object" && !Array.isArray(params)
          ? Object.fromEntries(
              Object.entries(params as Record<string, unknown>)
                .filter(([k, v]) => typeof v === "string" && k.length <= 64 && (v as string).length <= 256)
                .slice(0, 16)
                .map(([k, v]) => [k, v as string]),
            )
          : null;
      const paramsOrNull = storedParams && Object.keys(storedParams).length > 0 ? storedParams : null;
      // Outbox senders deliver at least once. With a stable `eventKey` the
      // write is idempotent (one row, one push, however often it is
      // redelivered) — the same guard billing lifecycle notices use. Senders
      // without one keep the original insert-per-call behaviour.
      if (typeof eventKey === "string" && eventKey.trim().length > 0) {
        try {
          const r = await insertParentInAppNotificationOnce(db, {
            parentId,
            learnerId: learnerId || null,
            category,
            template,
            title: String(title),
            body: body ? String(body) : "",
            link: link ? String(link) : null,
            eventKey: eventKey.trim().slice(0, 200),
            params: paramsOrNull,
          });
          if (r.inserted) {
            await emitCommsAudit({
              db,
              request,
              eventType: "IN_APP_NOTIFICATION_CREATED",
              tenantId: null,
              userId: parentId ?? null,
              learnerId: learnerId ?? null,
              details: { category, template, idempotent: true },
            });
          }
          return { status: r.inserted ? "created" : "duplicate" };
        } catch (err: any) {
          logger.error({ err, parentId, template }, "Failed to create in-app notification");
          return reply.code(500).send({ error: "Failed to create in-app notification" });
        }
      }
      try {
        const { parentInAppNotifications } = await import("@aivo/db");
        const [row] = await db
          .insert(parentInAppNotifications)
          .values({
            parentId,
            learnerId: learnerId || null,
            category,
            template,
            title: String(title).slice(0, 255),
            body: body ? String(body).slice(0, 4000) : null,
            link: link ? String(link).slice(0, 1024) : null,
            params: paramsOrNull,
          })
          .returning();
        // Mirror the in-app notification to the user's mobile devices (best-effort,
        // no-op when none registered). This is the single chokepoint through which
        // the documented events (subscription, baseline, PIN ready, invitations,
        // assignment, curriculum, seat/pilot warnings, payment failure, …) reach
        // push — they already create the in-app row here, so they now push too.
        const pushDelivery = await pushToUser(db, parentId, {
          title: String(title),
          body: body ? String(body) : undefined,
          data: {
            category,
            template,
            ...(row?.id ? { notificationId: row.id } : {}),
            ...(link ? { link: String(link) } : {}),
            ...(learnerId ? { learnerId: String(learnerId) } : {}),
          },
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "IN_APP_NOTIFICATION_CREATED",
          tenantId: null,
          userId: parentId ?? null,
          learnerId: learnerId ?? null,
          resourceId: row.id,
          details: { category, template },
        });
        return { status: "created", id: row.id, push: pushDelivery };
      } catch (err: any) {
        logger.error({ err, parentId, template }, "Failed to create in-app notification");
        return reply.code(500).send({ error: "Failed to create in-app notification" });
      }
    },
  );

  // Staging-only fixture insertion. Registration follows the other services:
  // test mode controls route registration, while each request re-checks both
  // the mode and fixture secret and answers anonymous 404 on failure.
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.COMMS_TEST_MODE === "1" &&
    Boolean(process.env.FIXTURE_AUTH_TOKEN)
  ) {
    app.post("/api/__test__/in-app-notification", async (request, reply) => {
      if (!fixtureGuard(request, reply)) return;
      const body = (request.body as any) || {};
      if (!body.parentId || !body.title || !body.body) {
        return reply.code(400).send({ error: "parentId, title and body are required" });
      }
      try {
        const { parentInAppNotifications } = await import("@aivo/db");
        const [row] = await db
          .insert(parentInAppNotifications)
          .values({
            parentId: String(body.parentId),
            learnerId: body.learnerId ? String(body.learnerId) : null,
            category: "fixture",
            template: "e2e_fixture",
            title: String(body.title).slice(0, 255),
            body: body.body ? String(body.body).slice(0, 4000) : null,
            link: body.link ? String(body.link).slice(0, 1024) : null,
          })
          .returning();
        return { status: "created", id: row.id };
      } catch (err) {
        logger.error({ err }, "Failed to create fixture in-app notification");
        return reply.code(500).send({ error: "Failed to create in-app notification" });
      }
    });
  }

  // ───────── RECOMMENDATION-PENDING NOTIFY (Sprint 5) ─────────
  // Internal endpoint called by recommendation-svc when new PENDING
  // recommendations are persisted for a learner. Sends the guardian an
  // email (when configured) AND an in-app notification deep-linking to the
  // approval panel. Digest suppression lives HERE, against the durable
  // in-app table: at most one notification per learner per 24h — additional
  // pending recommendations fold into the one the parent already has.
  //
  // Auth: the shared x-internal-key, OR the canonical internal service
  // envelope (x-service-token + service name, audience exactly comms-svc)
  // that recommendation-svc's callInternalService sends — without the
  // latter every recommendation-svc delivery (and every retry) was a 401.
  // See resolveCommsInternalCaller for the exact rules.
  //
  // Retry safety: recommendation-svc retries failed deliveries only within
  // a window strictly shorter than the 24h digest below, so a retry whose
  // earlier attempt actually landed here is answered "suppressed", never a
  // second in-app row or email.
  app.post("/api/comms/internal/recommendation-pending", async (request, reply) => {
    if (!resolveCommsInternalCaller(request.headers)) {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    const { parentId, parentEmail, learnerId, learnerName, count, topTitle, reminder } =
      (request.body as any) || {};
    if (!parentId || !learnerId || !topTitle) {
      return reply.code(400).send({ error: "parentId, learnerId and topTitle are required" });
    }

    // E2E-11 (LJ-D1): a reminder for a placement card the parent has not
    // answered. recommendation-svc sends it at 24 h and at 72 h. It is a
    // different notification from the first announcement, so it has its own
    // template and its own digest: the announcement's 24 h digest must not
    // swallow the 24 h reminder, and a retried reminder must not land twice.
    const placementReminder = parsePlacementReminder(reminder);
    if (reminder !== undefined && reminder !== null && !placementReminder) {
      return reply.code(400).send({ error: "reminder.stage must be 24h or 72h" });
    }
    const template = placementReminder ? "placement_consent_reminder" : "recommendation_pending";
    const digestMs = placementReminder ? PLACEMENT_REMINDER_DIGEST_MS : 24 * 60 * 60 * 1000;

    const { parentInAppNotifications } = await import("@aivo/db");
    const { and, eq, gte } = await import("drizzle-orm");
    const since = new Date(Date.now() - digestMs);
    const recent = await db
      .select({ id: parentInAppNotifications.id })
      .from(parentInAppNotifications)
      .where(
        and(
          eq(parentInAppNotifications.parentId, parentId),
          eq(parentInAppNotifications.learnerId, learnerId),
          eq(parentInAppNotifications.template, template),
          gte(parentInAppNotifications.createdAt, since),
        ),
      )
      .limit(1);
    if (recent.length > 0) {
      return { status: "suppressed", reason: placementReminder ? "reminder_digest" : "digest_24h" };
    }

    const n = Math.max(1, Number(count) || 1);
    const name = learnerName || "your learner";
    const reviewUrl = `${process.env.WEB_APP_URL || "http://localhost:3000"}/parent/learners/${learnerId}#recommendations`;
    const inUse = placementReminder ? placementInUseSentence(placementReminder.servedLevel) : null;
    const [row] = await db
      .insert(parentInAppNotifications)
      .values({
        parentId,
        learnerId,
        category: "recommendations",
        template,
        title: placementReminder
          ? n > 1
            ? `Reminder: ${n} placement decisions still need your answer`
            : `Reminder: a placement decision still needs your answer`
          : n > 1
            ? `${n} learning recommendations await your approval`
            : `A learning recommendation awaits your approval`,
        body: placementReminder
          ? `Starting with: ${String(topTitle).slice(0, 500)}. ${inUse} Nothing changes until you approve it.`
          : `Starting with: ${String(topTitle).slice(0, 500)}. Nothing changes until you approve it.`,
        link: `/parent/learners/${learnerId}#recommendations`,
      })
      .returning();

    let emailStatus: string = "skipped";
    if (parentEmail && isConfigured()) {
      const rendered = renderTemplate("recommendation_pending", {
        learnerName: name,
        count: n,
        topTitle,
        reviewUrl,
        ...(placementReminder ? { reminder: true, inUse } : {}),
      });
      try {
        const result = await sendEmail({
          to: parentEmail,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: template,
        });
        emailStatus = result.status;
      } catch (err: any) {
        logger.error({ err, parentId, learnerId }, "recommendation-pending email failed");
        emailStatus = "failed";
      }
    }
    await emitCommsAudit({
      db,
      request,
      eventType: "NOTIFICATION_SENT",
      tenantId: null,
      resourceId: row.id,
      details: {
        channel: "in_app+email",
        template,
        emailStatus,
        ...(placementReminder ? { reminderStage: placementReminder.stage } : {}),
      },
    });
    return { status: "created", id: row.id, emailStatus };
  });

  app.post("/api/comms/internal/recommendation-notice", async (request, reply) => {
    const caller = resolveCommsInternalCaller(request.headers);
    if (caller?.kind !== "service" || caller.serviceName !== "recommendation-svc") {
      return reply.code(401).send({ error: "Unauthorized" });
    }
    const { userId, email, learnerId, template, body, link, eventKey, push } =
      (request.body ?? {}) as Record<string, unknown>;
    const types = [
      "recommendation_applied", "recommendation_declined", "recommendation_failed",
      "recommendation_expired", "recommendation_reminder", "recommendation_pending",
    ];
    const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
    if (
      typeof userId !== "string" || !uuid.test(userId) ||
      typeof learnerId !== "string" || !uuid.test(learnerId) ||
      typeof template !== "string" || !types.includes(template) ||
      typeof body !== "string" || body.length === 0 || body.length > 500 ||
      typeof link !== "string" || !/^\/(?:parent|teacher|caregiver|therapist)\/[\w/?=&.-]+$/.test(link) ||
      typeof eventKey !== "string" || !/^[\w:.-]{1,200}$/.test(eventKey) ||
      (push !== undefined && typeof push !== "boolean")
    ) {
      return reply.code(400).send({ error: "Invalid recommendation notice" });
    }
    const rendered = renderTemplate(template, { body, levelChange: body });
    const { inserted } = await insertParentInAppNotificationOnce(db, {
      parentId: userId, learnerId, category: "recommendations", template,
      title: rendered.subject, body: rendered.text, link, eventKey, push: push === true,
    });
    const auditNotice = (status: string, emailStatus?: string) => emitCommsAudit({
      db, request, eventType: "NOTIFICATION_SENT", tenantId: null, userId,
      learnerId, resourceType: "parent_in_app_notification", resourceId: null,
      details: { channel: "in_app", template, status, eventKey, ...(emailStatus ? { emailStatus } : {}), actor: "recommendation-svc" },
    });
    if (!inserted) {
      await auditNotice("suppressed");
      return { status: "suppressed", reason: "duplicate_notice" };
    }
    let emailStatus = "skipped";
    if (typeof email === "string" && email && isConfigured()) {
      try {
        const result = await sendEmail({
          to: email, subject: rendered.subject, htmlBody: rendered.html,
          textBody: rendered.text, tag: template,
        });
        emailStatus = result.status;
      } catch (err) {
        logger.error({ err, userId, learnerId }, "recommendation notice email failed");
        emailStatus = "failed";
      }
    }
    await auditNotice("created", emailStatus);
    return { status: "created", emailStatus };
  });

  // Authenticated reads/writes for the signed-in parent on their own
  // notifications. We never let one user read another's inbox.
  app.get(
    "/api/comms/in-app-notifications",
    { schema: listInAppNotificationsSchema, preHandler: requireAuth },
    async (request) => {
      const user = (request as any).user;
      const { parentInAppNotifications } = await import("@aivo/db");
      const { desc, eq, and, isNull, sql } = await import("drizzle-orm");
      const q = (request.query as any) || {};
      const onlyUnread = q.unread === "true" || q.unread === "1";
      const learnerFilter = typeof q.learnerId === "string" ? q.learnerId : null;
      const where = [eq(parentInAppNotifications.parentId, user.sub)];
      if (onlyUnread) where.push(isNull(parentInAppNotifications.readAt));
      if (learnerFilter) where.push(eq(parentInAppNotifications.learnerId, learnerFilter));
      const items = await db
        .select()
        .from(parentInAppNotifications)
        .where(and(...where))
        .orderBy(desc(parentInAppNotifications.createdAt))
        .limit(100);
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(parentInAppNotifications)
        .where(
          and(
            eq(parentInAppNotifications.parentId, user.sub),
            isNull(parentInAppNotifications.readAt),
            ...(learnerFilter ? [eq(parentInAppNotifications.learnerId, learnerFilter)] : []),
          ),
        );
      // Every row carries its resolved destination: clients navigate to an
      // exact resource instead of parsing `link` or guessing a screen from the
      // title. An unresolvable link yields kind "none" + a reason, which the
      // clients render as an honest informational row.
      return {
        items: items.map((r: any) => ({ ...r, destination: resolveNotificationDestination(r) })),
        unreadCount: count,
      };
    },
  );

  // Mark notifications as read. Pass `{ ids: [...] }` to mark specific
  // rows, or `{ all: true, learnerId? }` to mark every unread notification
  // (optionally scoped to one learner). Always scoped to the caller — no
  // cross-user mutation possible.
  app.post(
    "/api/comms/in-app-notifications/mark-read",
    { schema: markInAppNotificationsReadSchema, preHandler: requireAuth },
    async (request, reply) => {
      const user = (request as any).user;
      const { parentInAppNotifications } = await import("@aivo/db");
      const { eq, and, inArray, isNull } = await import("drizzle-orm");
      const body = (request.body as any) || {};
      const ids: string[] = Array.isArray(body.ids)
        ? body.ids.filter((s: any) => typeof s === "string")
        : [];
      const all = body.all === true;
      const learnerId = typeof body.learnerId === "string" ? body.learnerId : null;
      if (!all && ids.length === 0) {
        return reply.code(400).send({ error: "Provide ids[] or { all: true }" });
      }
      const where = [
        eq(parentInAppNotifications.parentId, user.sub),
        isNull(parentInAppNotifications.readAt),
      ];
      if (!all) where.push(inArray(parentInAppNotifications.id, ids));
      if (learnerId) where.push(eq(parentInAppNotifications.learnerId, learnerId));
      const updated = await db
        .update(parentInAppNotifications)
        .set({ readAt: new Date() })
        .where(and(...where))
        .returning({ id: parentInAppNotifications.id });
      return { status: "ok", updated: updated.length };
    },
  );

  // ── Mobile-shaped aliases ───────────────────────────────────────────
  // The mobile app fetches a flat list by userId and marks a single item
  // read by id. Both read/write the same `parent_in_app_notifications`
  // table as the web in-app routes above. The list is the subject's own
  // (path userId equals the token subject), or an admin read inside the
  // scope requireSelfOrScopedAdmin enforces: PLATFORM_ADMIN, or a
  // DISTRICT_ADMIN of the user's own tenant. Mark-read is always the
  // caller's own rows.

  app.get(
    "/api/comms/notifications/:userId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const user = (request as any).user;
      const { userId } = request.params as { userId: string };
      if (!(await requireSelfOrScopedAdmin(db, request, user, userId, reply, "Forbidden", { op: "read", resource: "in_app_inbox" }))) return reply;
      const { parentInAppNotifications } = await import("@aivo/db");
      const { desc, eq } = await import("drizzle-orm");
      const rows = await db
        .select()
        .from(parentInAppNotifications)
        .where(eq(parentInAppNotifications.parentId, userId))
        .orderBy(desc(parentInAppNotifications.createdAt))
        .limit(100);
      // Flat shape the mobile useNotifications hook expects.
      return rows.map((r: any) => ({
        id: r.id,
        title: r.title,
        body: r.body ?? null,
        readAt: r.readAt instanceof Date ? r.readAt.toISOString() : r.readAt,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
        link: r.link ?? null,
        learnerId: r.learnerId ?? null,
        category: r.category ?? null,
        template: r.template ?? null,
        destination: resolveNotificationDestination(r),
      }));
    },
  );

  app.post(
    "/api/comms/notifications/:id/read",
    { preHandler: requireAuth },
    async (request, reply) => {
      const user = (request as any).user;
      const { id } = request.params as { id: string };
      const { parentInAppNotifications } = await import("@aivo/db");
      const { and, eq, isNull } = await import("drizzle-orm");
      const updated = await db
        .update(parentInAppNotifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(parentInAppNotifications.id, id),
            eq(parentInAppNotifications.parentId, user.sub),
            isNull(parentInAppNotifications.readAt),
          ),
        )
        .returning({ id: parentInAppNotifications.id });
      return { status: "ok", updated: updated.length };
    },
  );

  app.post(
    "/api/comms/internal/iep-notify",
    { schema: internalIepNotifySchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { template, to, data } = request.body as any;
      const allowed = new Set([
        "iep_in_review_parent",
        "iep_finalised_parent",
        "iep_comment_mention",
        "iep_progress_note",
        "iep_progress_report_sent",
        "iep_amendment_proposed",
        "iep_amendment_acknowledged",
        "iep_review_reminder",
      ]);
      if (!template || !to || !allowed.has(template)) {
        return reply.code(400).send({ error: "template and to required" });
      }
      const iepLearnerId = (data as any)?.learnerId ?? null;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to), template }, "IEP notify requested but email not configured (dev mode)");
        return { status: "dev_mode" };
      }
      const rendered = renderTemplate(template, data || {});
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: template,
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          learnerId: iepLearnerId,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template, to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to), template }, "Failed to send IEP notification");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          learnerId: iepLearnerId,
          details: { channel: "email", template, to, error: err.message },
        });
        // Best-effort; do not propagate failure beyond a 200-with-error.
        return { status: "failed" };
      }
    },
  );

  // Sends a "you've been invited to a learning team" email when a parent
  // invites a caregiver / co-parent / teacher / therapist via family-svc.
  // Internal-key auth — same pattern as the other /internal/* endpoints.
  app.post(
    "/api/comms/internal/team-invite",
    { schema: internalTeamInviteSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, inviterName, learnerName, role, acceptUrl } = (request.body as any) || {};
      if (!to || !acceptUrl) {
        return reply.code(400).send({ error: "to and acceptUrl required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to), role }, "Team invite requested but email not configured (dev mode)");
        return { status: "dev_mode", acceptUrl };
      }
      const rendered = renderTemplate("collaboration_invite", {
        inviterName: inviterName || "A parent",
        learnerName: learnerName || "their child",
        role: role || "team member",
        acceptUrl,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "collaboration_invite",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "collaboration_invite", to, role, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send team invite email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "collaboration_invite", to, role, error: err.message },
        });
        return { status: "failed" };
      }
    },
  );

  app.post(
    "/api/comms/internal/curriculum-update",
    { schema: internalCurriculumUpdateSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const body = ((request.body as Record<string, unknown> | null) ?? {});
      // Unknown kinds are refused, never rendered with another kind's copy.
      const invalid = curriculumUpdateRequestError(body);
      if (invalid) {
        return reply.code(400).send({ error: invalid });
      }
      const to = String(body.to).trim();
      const model = curriculumUpdateModel(body);
      const kind = model.kind as string;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to), kind }, "Curriculum update requested but email not configured (dev mode)");
        return { status: "dev_mode" };
      }
      const rendered = renderTemplate("curriculum_update", model);
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "curriculum_update",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "curriculum_update", to, kind, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send curriculum update email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "curriculum_update", to, kind, error: err.message },
        });
        return { status: "failed" };
      }
    },
  );

  app.post(
    "/api/comms/internal/password-reset",
    { schema: internalPasswordResetSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, resetUrl, name } = request.body as any;
      if (!to || !resetUrl) {
        return reply.code(400).send({ error: "to and resetUrl required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "Password reset requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode", resetUrl };
      }
      try {
        const result = await sendTemplateEmail({
          to,
          templateAlias: "password_reset",
          templateModel: { resetUrl, name: name || "there" },
          tag: "password_reset",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "password_reset", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send password reset email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "password_reset", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send password reset" });
      }
    },
  );

  app.post(
    "/api/comms/internal/verify-email",
    { schema: internalVerifyEmailSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, verifyUrl, name, dedupeKey } = request.body as any;
      if (!to || !verifyUrl) {
        return reply.code(400).send({ error: "to and verifyUrl required" });
      }
      if (dedupeKey !== undefined && !isVerifyEmailDedupeKey(dedupeKey)) {
        return reply.code(400).send({ error: "invalid_dedupe_key" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "Email verification requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode", verifyUrl };
      }
      if (dedupeKey) {
        // Canonical path: identity-svc already wrote the template row under
        // this key, so the enqueue collapses onto it ("duplicate") and the
        // worker stays the only writer of `sent`. The response is
        // accepted-for-delivery, never a delivery receipt.
        try {
          const { id, status } = await enqueueEmail(db, {
            kind: "template",
            to,
            templateAlias: "verify_email",
            templateModel: { verifyUrl, name: name || "there" },
            tag: "verify_email",
            dedupeKey,
          });
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_QUEUED",
            tenantId: null,
            resourceId: id,
            details: { channel: "email", template: "verify_email", to, status },
          });
          return { status, outboxId: id };
        } catch (err: any) {
          logger.error({ err: err?.message }, "Failed to enqueue verification email");
          return reply.code(500).send({ error: "Failed to send verification email" });
        }
      }
      try {
        const result = await sendTemplateEmail({
          to,
          templateAlias: "verify_email",
          templateModel: { verifyUrl, name: name || "there" },
          tag: "verify_email",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "verify_email", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send verification email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "verify_email", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send verification email" });
      }
    },
  );

  app.post(
    "/api/comms/internal/district-admin-invite",
    { schema: internalDistrictAdminInviteSchema },
    async (request, reply) => {
      // Shared internal secret — accepts INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY
      // so a single configured name authenticates every internal caller.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, name, districtName, inviteUrl } = request.body as any;
      if (!to || !inviteUrl) {
        return reply.code(400).send({ error: "to and inviteUrl required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "District admin invite requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode", inviteUrl };
      }
      const rendered = renderTemplate("district_admin_invite", {
        name: name || "there",
        districtName: districtName || "your district",
        inviteUrl,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "district_admin_invite",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "district_admin_invite", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send district admin invite email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "district_admin_invite", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send invite" });
      }
    },
  );

  app.post(
    "/api/comms/internal/parent-invite",
    { schema: internalParentInviteSchema },
    async (request, reply) => {
      // Shared internal secret — accepts INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY
      // so a single configured name authenticates every internal caller.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, name, districtName, schoolName, inviteUrl } = request.body as any;
      if (!to || !inviteUrl) {
        return reply.code(400).send({ error: "to and inviteUrl required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "Parent invite requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode", inviteUrl };
      }
      const rendered = renderTemplate("parent_invite", {
        name: name || "there",
        districtName: districtName || "your district",
        schoolName: schoolName || "",
        inviteUrl,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "parent_invite",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "parent_invite", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send parent invite email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "parent_invite", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send invite" });
      }
    },
  );

  app.post(
    "/api/comms/internal/trial-ending",
    { schema: internalTrialEndingSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, name, trialEndDate, daysLeft, renewalUrl, parentId, learnerId, subscriptionId } =
        (request.body as any) || {};
      if (!to && !parentId) {
        return reply.code(400).send({ error: "to or parentId required" });
      }

      const rendered = renderTemplate("trial_ending", {
        name: name || "there",
        trialEndDate: trialEndDate || "soon",
        daysLeft,
        renewalUrl: renewalUrl || "#",
      });

      let emailStatus: string | undefined;
      let messageId: string | undefined;
      // Email (best-effort — only when an address is present and email is set up).
      if (to && isConfigured()) {
        try {
          const result = await sendEmail({
            to,
            subject: rendered.subject,
            htmlBody: rendered.html,
            textBody: rendered.text,
            tag: "trial_ending",
            // Dedupe on (subscription, trial end): billing latches its
            // reminded-at column only AFTER a successful send, so a crash
            // between our 200 and that UPDATE re-POSTs the same reminder —
            // the email outbox collapses the duplicate here.
            dedupeKey: subscriptionId
              ? `trial_ending:${subscriptionId}:${trialEndDate || "soon"}`
              : undefined,
          });
          emailStatus = result.status;
          messageId = result.messageId;
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_SENT",
            tenantId: null,
            learnerId: learnerId ?? null,
            userId: parentId ?? null,
            resourceId: result.messageId ?? null,
            details: { channel: "email", template: "trial_ending", to, status: result.status },
          });
        } catch (err: any) {
          logger.error({ err, toHash: hashAddress(to) }, "Failed to send trial-ending email");
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_FAILED",
            tenantId: null,
            learnerId: learnerId ?? null,
            userId: parentId ?? null,
            details: { channel: "email", template: "trial_ending", to, error: err.message },
          });
        }
      } else if (to) {
        if (process.env.NODE_ENV === "production") {
          return reply.code(503).send({ error: "email_provider_unconfigured" });
        }
        emailStatus = "dev_mode";
      }

      // In-app notification for the parent (best-effort).
      let inAppId: string | undefined;
      if (parentId) {
        try {
          const { parentInAppNotifications } = await import("@aivo/db");
          const [row] = await db
            .insert(parentInAppNotifications)
            .values({
              parentId,
              learnerId: learnerId || null,
              category: "billing",
              template: "trial_ending",
              title: rendered.subject.slice(0, 255),
              body: `Add a plan to keep your learner's tutors and progress.`,
              link: (renewalUrl || "#").slice(0, 1024),
            })
            .returning();
          inAppId = row?.id;
        } catch (err: any) {
          logger.error({ err, parentId }, "Failed to create trial-ending in-app notification");
        }
      }

      return { status: emailStatus ?? "in_app_only", messageId, inAppId };
    },
  );

  // Renewal twin of /internal/trial-ending, fed by billing-svc's daily expiry
  // batch. That batch re-POSTs every due subscription each day of its 7-day
  // look-ahead window and has no reminded-at column of its own, so THIS route
  // is the latch: the email-outbox dedupeKey and the in-app existence guard
  // both key on (subscriptionId, periodEnd), collapsing the daily re-sends to
  // one notification per subscription per billing period.
  app.post(
    "/api/comms/internal/renewal-reminder",
    { schema: internalRenewalReminderSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, name, parentId, learnerId, subscriptionId, periodEnd, renewalUrl } =
        (request.body as any) || {};
      if (!subscriptionId || !periodEnd) {
        return reply.code(400).send({ error: "subscriptionId and periodEnd required" });
      }
      if (!to && !parentId) {
        return reply.code(400).send({ error: "to or parentId required" });
      }

      // The expiry batch only selects the subscription row (no email/name
      // join), so resolve the parent's address here when the caller didn't
      // pass one. An unknown parent is logged and answered 2xx — billing must
      // never retry a permanently-bad row forever.
      let email: string | null = to || null;
      let displayName: string | null = name || null;
      if (!email && parentId) {
        try {
          const { users } = await import("@aivo/db");
          const { eq } = await import("drizzle-orm");
          const [user] = await db
            .select({ email: users.email, name: users.name })
            .from(users)
            .where(eq(users.id, parentId))
            .limit(1);
          email = user?.email ?? null;
          displayName = displayName ?? user?.name ?? null;
        } catch (err: any) {
          logger.warn({ err: err?.message ?? String(err), parentId }, "renewal-reminder parent lookup failed");
        }
      }

      // Normalise to the date part so re-POSTs with different ISO
      // serialisations of the same period end still collapse.
      const renewalDate = String(periodEnd).slice(0, 10);
      const dedupeKey = `renewal_reminder:${subscriptionId}:${renewalDate}`;
      const rendered = renderTemplate("renewal_reminder", {
        name: displayName || "there",
        renewalDate,
        renewalUrl: renewalUrl || "#",
      });

      let emailStatus: string | undefined;
      let messageId: string | undefined;
      if (email && isConfigured()) {
        try {
          const result = await sendEmail({
            to: email,
            subject: rendered.subject,
            htmlBody: rendered.html,
            textBody: rendered.text,
            tag: "renewal_reminder",
            dedupeKey,
          });
          emailStatus = result.status;
          messageId = result.messageId;
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_SENT",
            tenantId: null,
            learnerId: learnerId ?? null,
            userId: parentId ?? null,
            resourceId: result.messageId ?? null,
            details: { channel: "email", template: "renewal_reminder", to: email, status: result.status },
          });
        } catch (err: any) {
          logger.error({ err, toHash: hashAddress(email) }, "Failed to send renewal-reminder email");
          await emitCommsAudit({
            db,
            request,
            eventType: "NOTIFICATION_FAILED",
            tenantId: null,
            learnerId: learnerId ?? null,
            userId: parentId ?? null,
            details: { channel: "email", template: "renewal_reminder", to: email, error: err.message },
          });
        }
      } else if (email) {
        if (process.env.NODE_ENV === "production") {
          return reply.code(503).send({ error: "email_provider_unconfigured" });
        }
        emailStatus = "dev_mode";
      } else {
        logger.warn(
          { parentId, subscriptionId },
          "renewal-reminder email skipped — parent not found or has no email on file",
        );
      }

      // In-app notification (best-effort), guarded on the same key so the
      // daily re-POSTs don't stack up on the parent dashboard.
      let inApp: "created" | "duplicate" | undefined;
      if (parentId) {
        try {
          const r = await insertParentInAppNotificationOnce(db, {
            parentId,
            learnerId: learnerId || null,
            category: "billing",
            template: "renewal_reminder",
            title: rendered.subject,
            body: `Your subscription renews on ${renewalDate}. Review your plan and payment details anytime.`,
            link: renewalUrl || null,
            eventKey: dedupeKey,
          });
          inApp = r.inserted ? "created" : "duplicate";
        } catch (err: any) {
          logger.error({ err, parentId }, "Failed to create renewal-reminder in-app notification");
        }
      }

      return { status: emailStatus ?? "in_app_only", messageId, inApp };
    },
  );

  app.post(
    "/api/comms/internal/school-admin-invite",
    { schema: internalSchoolAdminInviteSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, name, schoolName, inviteUrl } = request.body as any;
      if (!to || !inviteUrl) {
        return reply.code(400).send({ error: "to and inviteUrl required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "School admin invite requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode", inviteUrl };
      }
      const rendered = renderTemplate("school_admin_invite", {
        name: name || "there",
        schoolName: schoolName || "your school",
        inviteUrl,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "school_admin_invite",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "school_admin_invite", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send school admin invite email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "school_admin_invite", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send invite" });
      }
    },
  );

  app.post(
    "/api/comms/internal/teacher-invite",
    { schema: internalTeacherInviteSchema },
    async (request, reply) => {
      // Shared internal secret — accepts INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY
      // so a single configured name authenticates every internal caller.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, name, schoolName, inviteUrl, role } = request.body as any;
      if (!to || !inviteUrl) {
        return reply.code(400).send({ error: "to and inviteUrl required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "Teacher invite requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode", inviteUrl };
      }
      const rendered = renderTemplate("teacher_invite", {
        name: name || "there",
        schoolName: schoolName || "your school",
        inviteUrl,
        role,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "teacher_invite",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "teacher_invite", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send teacher invite email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "teacher_invite", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send invite" });
      }
    },
  );

  app.post(
    "/api/comms/internal/teacher-invite-parent",
    { schema: internalTeacherInviteParentSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, teacherName, schoolName, childName, notes, acceptUrl } = request.body as any;
      if (!to || !acceptUrl) {
        return reply.code(400).send({ error: "to and acceptUrl required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "Teacher→parent invite requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode", acceptUrl };
      }
      const rendered = renderTemplate("teacher_invite_parent", {
        teacherName: teacherName || "Your child's teacher",
        schoolName: schoolName || "the school",
        childName: childName || "your child",
        notes,
        acceptUrl,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "teacher_invite_parent",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "teacher_invite_parent", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send teacher→parent invite email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "teacher_invite_parent", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send invite" });
      }
    },
  );

  // Sprint C-08 — team contribution nudge. Called by comms-svc's own
  // invite-reminder batch (and reusable by family-svc) when a teammate who
  // accepted ≥48h ago still hasn't contributed. The batch enforces the 7-day
  // cap + opt-out; this route just renders + sends the warm one-CTA email.
  // The CTA lands the teammate on accept-invite (which routes them to the
  // role-appropriate contribution surface); the unsubscribe link records an
  // opt-out so the batch skips them next time.
  app.post(
    "/api/comms/internal/contribution-nudge",
    { schema: internalContributionNudgeSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, kind, inviteId, learnerName, inviterName } = (request.body as any) || {};
      if (!to || !kind) {
        return reply.code(400).send({ error: "to and kind required" });
      }
      const appUrl = process.env.WEB_APP_URL || "http://localhost:3000";
      // The link carries the opaque invite id, never the recipient address
      // (a URL ends up in browser history, proxy logs and provider click logs).
      const contributeUrl = `${appUrl.replace(/\/$/, "")}/accept-invite${
        inviteId ? `?invite=${encodeURIComponent(String(inviteId))}` : ""
      }`;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to), kind }, "Contribution nudge requested but email not configured (dev mode)");
        return { status: "dev_mode", contributeUrl };
      }
      const rendered = renderTemplate(
        "contribution_nudge",
        withUnsubscribeLink("contribution_nudge", to, { kind, learnerName, inviterName, contributeUrl }),
      );
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "contribution_nudge",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "contribution_nudge", to, kind, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send contribution nudge email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "contribution_nudge", to, kind, error: err.message },
        });
        return { status: "failed" };
      }
    },
  );

  // Sprint C-08 — teacher→parent invite expiry warning. Called by the
  // invite-reminder batch when a PENDING token invite is < 24h from expiry.
  app.post(
    "/api/comms/internal/invite-expiry-warning",
    { schema: internalInviteExpiryWarningSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, learnerName, teacherName, acceptUrl, expiresAt } = (request.body as any) || {};
      if (!to) {
        return reply.code(400).send({ error: "to required" });
      }
      let hoursLeft: number | null = null;
      if (expiresAt) {
        const ms = new Date(expiresAt).getTime() - Date.now();
        if (!Number.isNaN(ms)) hoursLeft = Math.max(0, Math.round(ms / (60 * 60 * 1000)));
      }
      const appUrl = process.env.WEB_APP_URL || "http://localhost:3000";
      const resolvedAcceptUrl = acceptUrl || `${appUrl.replace(/\/$/, "")}/accept-invite`;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to) }, "Invite expiry warning requested but email not configured (dev mode)");
        return { status: "dev_mode", acceptUrl: resolvedAcceptUrl };
      }
      const rendered = renderTemplate("invite_expiry_warning", {
        learnerName,
        teacherName,
        acceptUrl: resolvedAcceptUrl,
        hoursLeft,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "invite_expiry_warning",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "invite_expiry_warning", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send invite expiry warning email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "invite_expiry_warning", to, error: err.message },
        });
        return { status: "failed" };
      }
    },
  );

  // DDR-0001 (invite gate) — a stale-invite holder asked identity-svc's public
  // POST /api/auth/invite/request-new for a fresh link. identity-svc has
  // already rotated the token server-side and calls this to tell the INVITER;
  // the email never carries a token or invite link — the fresh link travels
  // only through the inviter's own resend flow.
  app.post(
    "/api/comms/internal/invite-request-new",
    { schema: internalInviteRequestNewSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, inviterName, inviteeEmail, inviteKind } = (request.body as any) || {};
      if (!to || !inviteeEmail) {
        return reply.code(400).send({ error: "to and inviteeEmail required" });
      }
      const appUrl = (process.env.WEB_APP_URL || "http://localhost:3000").replace(/\/$/, "");
      const consoleUrl = appUrl;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "Invite request-new notification requested but email not configured (dev mode)",
        );
        return { status: "dev_mode", consoleUrl };
      }
      const rendered = renderTemplate("invite_request_new", {
        inviterName,
        inviteeEmail,
        inviteKind,
        consoleUrl,
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "invite_request_new",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "invite_request_new", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send invite request-new email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "invite_request_new", to, error: err.message },
        });
        return { status: "failed" };
      }
    },
  );

  // Sprint C-13 — brain-profile change review reminder. Called by the
  // brain-change-reminder batch when a structural change has gone un-acked for
  // 7 days. The CTA lands the parent on the change timeline; the unsubscribe
  // link routes to the notification preferences (the single brain_profile_changed
  // toggle that the batch's opt-out check reads). One reminder per change.
  app.post(
    "/api/comms/internal/brain-change-reminder",
    { schema: internalBrainChangeReminderSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, learnerId, learnerName, count } = (request.body as any) || {};
      if (!to || !learnerId) {
        return reply.code(400).send({ error: "to and learnerId required" });
      }
      const appUrl = (process.env.WEB_APP_URL || "http://localhost:3000").replace(/\/$/, "");
      const reviewUrl = `${appUrl}/parent/learners/${encodeURIComponent(learnerId)}/brain-timeline`;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to), learnerId }, "Brain change reminder requested but email not configured (dev mode)");
        return { status: "dev_mode", reviewUrl };
      }
      const rendered = renderTemplate(
        "brain_changes_reminder",
        withUnsubscribeLink("brain_changes_reminder", to, { learnerName, count: count ?? 1, reviewUrl }),
      );
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "brain_changes_reminder",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          learnerId: learnerId ?? null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "brain_changes_reminder", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send brain change reminder email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          learnerId: learnerId ?? null,
          details: { channel: "email", template: "brain_changes_reminder", to, error: err.message },
        });
        return { status: "failed" };
      }
    },
  );

  // Sprint C-16 — the contributor "your input shaped X" acknowledgement email.
  // Called by web-v2's approval write path when a parent APPROVES a profile that
  // folded THIS contributor's input. Role-aware (teacher/caregiver/therapist),
  // one optional CTA to the contributor's "Your contributions" surface,
  // unsubscribe link to their notification preferences. PRIVACY: the payload
  // carries ONLY the contributor's own folded items (label + their reasoning
  // snippet) + the learner's first name — the route rejects anything else by
  // construction (it only reads those fields), and the template escapes the
  // user-authored snippet. Content-safety tested.
  app.post(
    "/api/comms/internal/contribution-acknowledged",
    { schema: internalContributionAcknowledgedSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, role, learnerFirstName, items, contributionsUrl } = (request.body as any) || {};
      if (!to || (role !== "teacher" && role !== "caregiver" && role !== "therapist")) {
        return reply
          .code(400)
          .send({ error: "to and role (teacher|caregiver|therapist) required" });
      }
      const appUrl = (process.env.WEB_APP_URL || "http://localhost:3000").replace(/\/$/, "");
      const resolvedContributionsUrl =
        typeof contributionsUrl === "string" && contributionsUrl.length > 0
          ? contributionsUrl
          : appUrl;
      // Privacy: forward ONLY label + reasoning for the contributor's own items.
      const safeItems = Array.isArray(items)
        ? items.map((i: any) => ({ label: i?.label, reasoning: i?.reasoning }))
        : [];
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to), role },
          "Contribution acknowledgement requested but email not configured (dev mode)",
        );
        return { status: "dev_mode", contributionsUrl: resolvedContributionsUrl };
      }
      const template = `contribution_acknowledged_${role}`;
      // The caller's unsubscribeUrl (if any) is replaced by the signed
      // one-click link for this recipient and category.
      const rendered = renderTemplate(
        template,
        withUnsubscribeLink(template, to, {
          learnerFirstName,
          items: safeItems,
          contributionsUrl: resolvedContributionsUrl,
        }),
      );
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: template,
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template, to, role, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send contribution acknowledgement email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template, to, role, error: err.message },
        });
        return { status: "failed" };
      }
    },
  );

  app.post(
    "/api/comms/internal/staff-credentials",
    { schema: internalStaffCredentialsSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, name, roleLabel, schoolName, tempPassword, loginUrl } = request.body as any;
      if (!to || !tempPassword) {
        return reply.code(400).send({ error: "to and tempPassword required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to) },
          "Staff credentials requested but email not configured, link logged for dev",
        );
        return { status: "dev_mode" };
      }
      const rendered = renderTemplate("staff_credentials", {
        name: name || "there",
        roleLabel: roleLabel || "staff member",
        schoolName: schoolName || "your school",
        tempPassword,
        loginUrl: loginUrl || "#",
      });
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "staff_credentials",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "staff_credentials", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send staff credentials email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "staff_credentials", to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send credentials" });
      }
    },
  );

  app.post(
    "/api/comms/internal/admin-alert",
    { schema: internalAdminAlertSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const body = request.body as any;
      const {
        to,
        severity,
        tutorSku,
        modelUsed,
        learnerId,
        flagReason,
        flagConfidence,
        contentSnippet,
        timestamp,
      } = body || {};
      if (!to || !flagReason) {
        return reply.code(400).send({ error: "to and flagReason required" });
      }
      const subject = `[AIVO Safety ${String(severity || "alert").toUpperCase()}] ${flagReason} flagged on ${tutorSku || "unknown tutor"}`;
      const anonLearner = learnerId
        ? `learner:${String(learnerId).slice(0, 8)}…`
        : "unknown learner";
      const lines = [
        `Severity: ${severity || "high"}`,
        `Time: ${timestamp || new Date().toISOString()}`,
        `Tutor SKU: ${tutorSku || "n/a"}`,
        `Model: ${modelUsed || "n/a"}`,
        `Learner (anonymized): ${anonLearner}`,
        `Flag reason: ${flagReason}`,
        `Confidence: ${flagConfidence != null ? flagConfidence : "n/a"}`,
        ``,
        `--- Content snippet ---`,
        String(contentSnippet || "").slice(0, 500),
      ];
      const text = lines.join("\n");
      const html = `<pre style="font-family:ui-monospace,monospace;font-size:13px;line-height:1.5">${text.replace(/[<>&]/g, (c) => (({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }) as any)[c])}</pre>`;

      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to), flagReason, tutorSku },
          "Admin safety alert (email not configured, logged to stdout)",
        );
        return { status: "logged_only", to, subject };
      }
      try {
        const result = await sendEmail({
          to,
          subject,
          htmlBody: html,
          textBody: text,
          tag: "safety_alert",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "SAFETY_ALERT_DISPATCHED",
          tenantId: null,
          learnerId: learnerId ?? null,
          resourceId: result.messageId ?? null,
          details: { kind: "admin_alert", severity: severity ?? null, flagReason, tutorSku: tutorSku ?? null, status: result.status },
        });
        return { status: result.status, messageId: result.messageId, to };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send admin safety alert");
        return reply.code(500).send({ error: "Failed to send admin alert" });
      }
    },
  );

  // ───────── SPEECH BUDDY safety alert (internal) ─────────
  // Called by ai-svc whenever the multi-layer safety filter raises a
  // hard flag (self-harm or abuse-disclosure). The payload deliberately
  // contains NO transcript text — only category, severity, correlation id,
  // anonymised learner hash, and ageBand. The guardian is paged through
  // their preferred channel; on-call moderators are CC'd for self_harm
  // and abuse_disclosure (15-minute SLA per the safety policy).
  app.post(
    "/api/comms/internal/speech-buddy-safety",
    { schema: internalSpeechBuddySafetySchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, learnerIdHash, category, severity, correlationId, ageBand, raisedAt, learnerId, tenantId, context, excerpt } =
        (request.body as any) || {};
      if (!category || !correlationId) {
        return reply.code(400).send({ error: "category and correlationId required" });
      }
      // SEC-3: no made-up fallback address (this used to "page"
      // safety@aivo.local, which cannot receive mail). Production/staging
      // refuse to boot without SAFETY_MODERATOR_EMAIL (boot-env.ts); dev/test
      // get a clearly local default; anything else is null and the flag is
      // tracked in the durable safety queue below instead.
      const moderatorAddr = safetyModeratorEmail();
      const guardianAddr = typeof to === "string" && to.length > 0 ? to : null;
      const { subject, text, html } = speechBuddySafetyMessage({
        severity,
        category,
        ageBand,
        learnerIdHash,
        correlationId,
        raisedAt,
      });
      // D14 routing (safety-routing.ts): an abuse disclosure never goes to
      // the guardian by default; suicide and self-harm in a school context
      // also reach the school's counselor and designated reporter. Hard
      // flags always page the on-call safety moderator, so a human is told
      // even if every other lookup failed.
      const contacts = await resolveSafetyContacts(db, { learnerId, tenantId, context });
      const routing = routeSafetyFlag({
        category: String(category),
        severity: severity == null ? null : String(severity),
        guardianAddr,
        moderatorAddr,
        contacts,
      });
      const recipients: string[] = routing.recipients.map((r) => r.address);
      const pagesModerator = routing.pagesModerator;
      const moderatorUnpaged = pagesModerator && !moderatorAddr;
      if (moderatorUnpaged) {
        logger.error(
          { category, correlationId },
          "SAFETY_MODERATOR_EMAIL is not configured — hard flag cannot page the moderator",
        );
      }
      const undeliverable = !isConfigured() || recipients.length === 0;
      // Write the flag to the durable safety queue (X13: Postgres,
      // lib/safety-queue.ts; the comms.safety-queue-resend job re-sends it to
      // the moderator and raises an ops alert while it stays unsent); true
      // only when the write landed. The write can fail (database
      // unreachable); a flag that reached neither a moderator nor the queue
      // is never reported as "queued".
      const queueHardFlag = async (reason: "moderator_unconfigured" | "no_recipients" | "send_failed"): Promise<boolean> => {
        try {
          // X15: the correlation id reaches the database only as a bound
          // parameter; it is never refused for its shape.
          const { id: queueId, duplicate } = await safetyQueueStore(db).enqueue({
            correlationId: String(correlationId),
            category: String(category),
            severity: severity == null ? null : String(severity),
            ageBand: ageBand == null ? null : String(ageBand),
            learnerIdHash: learnerIdHash == null ? null : String(learnerIdHash),
            raisedAt: raisedAt == null ? null : String(raisedAt),
            reason,
          });
          logger.error(
            { queueId, duplicate, category, correlationId, reason },
            "Speech Buddy hard flag queued — moderator not paged",
          );
          return true;
        } catch (qErr) {
          logger.error({ err: qErr, category, correlationId, reason }, "Failed to queue hard flag");
          return false;
        }
      };
      // Set when a moderator page that could not be made was written to the
      // safety queue while the guardian send continues.
      let moderatorQueued = false;
      if (undeliverable || moderatorUnpaged) {
        // Never silently drop a hard flag. Persist to the safety queue so
        // the comms.safety-queue-resend job pages the moderator later; if
        // SAFETY_HARD_FLAG_FAIL_FATAL=1 we 500 to force the caller to
        // retry instead of believing delivery succeeded. A moderator page
        // that could not be made is queued the same way even when the
        // guardian can still be emailed (that send continues below).
        const isHard = pagesModerator;
        if (isHard) {
          const queuedOk = await queueHardFlag(moderatorUnpaged ? "moderator_unconfigured" : "no_recipients");
          if (process.env.SAFETY_HARD_FLAG_FAIL_FATAL === "1") {
            return reply
              .code(500)
              .send({ error: "no recipients available for hard flag", category, correlationId });
          }
          if (undeliverable) {
            if (!queuedOk) {
              // Neither delivered nor queued: 5xx, so the caller keeps its
              // own durable copy (ai-svc queues locally on a non-2xx) instead
              // of believing a "queued" that did not happen.
              return reply
                .code(500)
                .send({ error: "hard flag could not be delivered or queued", category, correlationId });
            }
            return reply.code(202).send({ status: "queued", recipients, subject, correlationId });
          }
          moderatorQueued = queuedOk;
        } else {
          logger.warn(
            { recipientCount: Array.isArray(recipients) ? recipients.length : 0, category, severity, correlationId },
            "Speech Buddy safety alert (email not configured or no recipients; logged only)",
          );
          return { status: "logged_only", recipients, subject };
        }
      }
      const results: Array<{ to: string; status: string; messageId?: string; error?: string }> = [];
      for (const addr of recipients) {
        try {
          const r = await sendEmail({
            to: addr,
            subject,
            htmlBody: html,
            textBody: text,
            tag: "speech_buddy_safety",
            // X13: one moderator page per flag. The queue's resend job sends
            // under the same key, so a retried flag never pages twice.
            ...(pagesModerator && addr === moderatorAddr
              ? { dedupeKey: moderatorPageDedupeKey(String(correlationId)) }
              : {}),
          });
          results.push({ to: addr, status: r.status, messageId: r.messageId });
        } catch (err: any) {
          logger.error({ err, toHash: hashAddress(addr), category }, "Failed to send Speech Buddy safety alert");
          results.push({ to: addr, status: "failed", error: err.message });
        }
      }
      const acceptedCount = results.filter((r) => r.status !== "failed").length;
      const failedCount = results.length - acceptedCount;
      // The audit row records a page only when a send to the moderator was
      // actually accepted — not when none was configured, and not when the
      // send threw (its result above is "failed").
      const moderatorSendAccepted =
        !!moderatorAddr && results.some((r) => r.to === moderatorAddr && r.status !== "failed");
      // X14: a configured moderator whose send failed is a moderator who was
      // not paged — the same as an unconfigured one. Queue that page so the
      // flag is tracked, exactly as for an unconfigured moderator.
      const moderatorSendFailed = pagesModerator && !!moderatorAddr && !moderatorSendAccepted;
      if (moderatorSendFailed) moderatorQueued = await queueHardFlag("send_failed");
      const moderatorNotPaged = moderatorUnpaged || moderatorSendFailed;
      const alertId = await recordSafetyAlert(db, {
        learnerId: typeof learnerId === "string" ? learnerId : null,
        tenantId: typeof tenantId === "string" ? tenantId : null,
        correlationId: String(correlationId),
        category: String(category),
        contacts,
        excerpt: typeof excerpt === "string" ? excerpt : null,
        sourceSurface: "speech_buddy",
        recipients: [
          ...routing.recipients.map((r) => {
            const sent = results.find((x) => x.to === r.address);
            const status: "sent" | "queued" | "failed" =
              sent && sent.status !== "failed" ? "sent" : r.role === "moderator" && moderatorQueued ? "queued" : "failed";
            return { address: r.address, role: r.role, status, messageId: sent?.messageId ?? null };
          }),
          ...(moderatorUnpaged && moderatorQueued ? [{ address: "safety-queue", role: "moderator" as const, status: "queued" as const }] : []),
        ],
      });
      if (alertId === null && typeof learnerId === "string") {
        logger.warn({ category, correlationId }, "Speech Buddy safety flag delivered but no adult alert record was written");
      }
      const auditWritten = await emitCommsAudit({
        db,
        request,
        eventType: "SAFETY_ALERT_DISPATCHED",
        tenantId: null,
        resourceId: correlationId,
        details: {
          kind: "speech_buddy_safety",
          category,
          severity: severity ?? null,
          ageBand: ageBand ?? null,
          recipientCount: recipients.length,
          acceptedCount,
          failedCount,
          moderatorPaged: pagesModerator ? moderatorSendAccepted : null,
          moderatorQueued: moderatorNotPaged ? moderatorQueued : null,
          context: contacts.context,
          recipientRoles: routing.recipients.map((r) => r.role),
          guardianWithheld: routing.guardianWithheld,
          alertId,
        },
      });
      // X14: the audit append no longer fails silently. A delivery that
      // happened is not withdrawn because its audit row failed (the caller
      // would re-send it), but the response and an error-level log say so.
      if (!auditWritten) {
        logger.error({ category, correlationId }, "Speech Buddy safety alert dispatched but its audit row was not written");
        // X14 (owner accepted the recommended default on 2026-11-15): the
        // answer stays a success with audit "failed" (a 5xx would make
        // ai-svc store the alert and send it again, paging the moderator
        // twice), and ops is paged so the missing audit row is handled.
        // Ids and counts only: no address, no learner hash. The page is NOT
        // awaited: OpsAlertClient.page can wait up to its 5 s attempt
        // timeout (and then an outbox write) while ai-svc gives this route
        // 2 s; an answer held past that would make ai-svc queue and re-send
        // the flag, paging the moderator twice. pageOps never rejects.
        void pageOps({
          severity: "warning",
          title: "Speech Buddy safety alert sent without its audit row",
          message:
            "comms-svc delivered a Speech Buddy safety alert but could not write its SAFETY_ALERT_DISPATCHED audit row, so the audit trail lacks this delivery. Check the comms-svc database connection, then record the delivery from the correlation id in context (email outbox, tag speech_buddy_safety).",
          context: {
            route: "/api/comms/internal/speech-buddy-safety",
            correlationId: String(correlationId),
            category: String(category),
            severity: severity == null ? null : String(severity),
            acceptedCount,
            failedCount,
            moderatorPaged: pagesModerator ? moderatorSendAccepted : null,
          },
        });
      }
      const audit = auditWritten ? undefined : ("failed" as const);
      const moderatorState = moderatorUnpaged ? "unconfigured" : moderatorSendFailed ? "send_failed" : null;
      // A moderator who was not paged (unconfigured, or the send failed) is
      // tracked in the safety queue unless that write failed; then nothing
      // tracks the missing page, so the caller gets a 5xx and keeps its own
      // durable copy. Guardian sends above are never withheld — a human is
      // still told when one can be.
      if (moderatorState && !moderatorQueued) {
        return reply.code(500).send({
          error: "moderator not paged and the safety queue write failed",
          category,
          correlationId,
          moderator: `${moderatorState}_unqueued`,
          results,
          ...(audit ? { audit } : {}),
        });
      }
      if (moderatorState && process.env.SAFETY_HARD_FLAG_FAIL_FATAL === "1") {
        return reply.code(500).send({
          error: "moderator not paged",
          category,
          correlationId,
          moderator: `${moderatorState}_queued`,
          results,
          ...(audit ? { audit } : {}),
        });
      }
      if (acceptedCount === 0) {
        // X14: every send failed. This used to answer 200 "ok", so the caller
        // believed a human had been told. A hard flag that reached no one is
        // in the safety queue (above): 202 "queued", the same answer as a flag
        // with no recipients. A soft flag has no queue: 500 (a declared
        // response of this route), so the caller knows nothing was delivered.
        if (pagesModerator) {
          return reply.code(202).send({
            status: "queued",
            correlationId,
            moderator: `${moderatorState}_queued`,
            results,
            ...(audit ? { audit } : {}),
          });
        }
        return reply.code(500).send({
          error: "safety alert could not be delivered",
          category,
          correlationId,
          results,
          ...(audit ? { audit } : {}),
        });
      }
      return {
        status: failedCount > 0 ? "partial" : "ok",
        results,
        ...(moderatorState ? { moderator: `${moderatorState}_queued` } : {}),
        ...(audit ? { audit } : {}),
      };
    },
  );

  // Sprint 9 — billing alert for district seat-self-service requests.
  // Internal-only; identity-svc calls this when a district admin asks
  // for more seats. Same internal-key auth as the other /internal/*
  // endpoints, dedicated payload shape so we don't piggy-back on the
  // safety-alert handler.
  app.post(
    "/api/comms/internal/billing-alert",
    { schema: internalBillingAlertSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const {
        kind,
        tenantId,
        tenantName,
        currentSeats,
        requestedSeats,
        requesterEmail,
        justification,
        requestId,
      } = (request.body as any) || {};
      if (!kind || !tenantId) {
        return reply.code(400).send({ error: "kind and tenantId required" });
      }
      const to = process.env.BILLING_ALERT_EMAIL || "billing@aivo.local";
      const subject = `[AIVO Billing] ${kind} — ${tenantName || tenantId}`;
      const lines = [
        `Kind: ${kind}`,
        `Tenant: ${tenantName || ""} (${tenantId})`,
        `Requester: ${requesterEmail || "n/a"}`,
        `Current seats: ${currentSeats ?? "n/a"}`,
        `Requested seats: ${requestedSeats ?? "n/a"}`,
        `Request id: ${requestId || "n/a"}`,
        ``,
        `--- Justification ---`,
        String(justification || "").slice(0, 2000),
      ];
      const text = lines.join("\n");
      const html = `<pre style="font-family:ui-monospace,monospace;font-size:13px;line-height:1.5">${text.replace(/[<>&]/g, (c) => (({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }) as any)[c])}</pre>`;
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn(
          { toHash: hashAddress(to), kind, tenantId, requestId },
          "Billing alert (email not configured, logged to stdout)",
        );
        return { status: "logged_only", to, subject };
      }
      try {
        const result = await sendEmail({
          to,
          subject,
          htmlBody: html,
          textBody: text,
          tag: "billing_alert",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "BILLING_ALERT_DISPATCHED",
          tenantId: typeof tenantId === "string" ? tenantId : null,
          resourceId: typeof requestId === "string" ? requestId : null,
          details: { kind, requestedSeats: requestedSeats ?? null, currentSeats: currentSeats ?? null, status: result.status },
        });
        return { status: result.status, messageId: result.messageId, to };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to), kind }, "Failed to send billing alert");
        return reply.code(500).send({ error: "Failed to send billing alert" });
      }
    },
  );

  // ───────── STATUS-PAGE SUBSCRIBER NOTIFICATION (internal) ─────────
  // Called by status-page-svc when an incident is opened or resolved, or when
  // maintenance is scheduled, once per email subscriber. Same internal-key
  // auth as the other /internal/* endpoints. The payload carries only
  // status-page facts (title, impact, window, public URL) — no learner data.
  app.post(
    "/api/comms/internal/status-notification",
    { schema: internalStatusNotificationSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to, kind, title, impact, componentIds, scheduledStart, scheduledEnd, statusPageUrl } =
        (request.body as any) || {};
      if (!to || !kind || !title) {
        return reply.code(400).send({ error: "to, kind and title required" });
      }
      const KINDS: Record<string, string> = {
        incident_created: "Incident",
        incident_resolved: "Incident resolved",
        maintenance_scheduled: "Scheduled maintenance",
      };
      const kindLabel = KINDS[kind];
      if (!kindLabel) {
        return reply.code(400).send({ error: `kind must be one of ${Object.keys(KINDS).join(", ")}` });
      }
      const subject = `[AIVO Status] ${kindLabel}: ${title}`;
      const lines = [
        `${kindLabel}: ${title}`,
        ...(impact ? [`Impact: ${impact}`] : []),
        ...(Array.isArray(componentIds) && componentIds.length > 0
          ? [`Affected components: ${componentIds.join(", ")}`]
          : []),
        ...(scheduledStart ? [`Window: ${scheduledStart} → ${scheduledEnd || "TBD"}`] : []),
        ``,
        `Current status: ${statusPageUrl || "https://help.aivolearning.com/status"}`,
        ``,
        `You are receiving this because this address is subscribed to AIVO status updates.`,
      ];
      const text = lines.join("\n");
      const html = `<pre style="font-family:ui-monospace,monospace;font-size:13px;line-height:1.5">${text.replace(/[<>&]/g, (c) => (({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }) as any)[c])}</pre>`;

      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to), kind }, "Status notification (email not configured, logged to stdout)");
        return { status: "logged_only", to, subject };
      }
      try {
        const result = await sendEmail({
          to,
          subject,
          htmlBody: html,
          textBody: text,
          tag: "status_notification",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "status_notification", kind, to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId, to };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to), kind }, "Failed to send status notification");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "status_notification", kind, to, error: err.message },
        });
        return reply.code(500).send({ error: "Failed to send status notification" });
      }
    },
  );

  app.get("/api/comms/status", { schema: commsStatusSchema }, async () => {
    // Sprint 12.7 — replaced `push: "stub"` with real adapter discovery.
    // FCM and APNs are independent; we report each one's configured
    // state. The actual fan-out runs through providers/push-router.ts.
    const fcm = process.env.FCM_SERVICE_ACCOUNT_JSON ? "connected" : "not_configured";
    const apns =
      process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID && process.env.APNS_PRIVATE_KEY
        ? "connected"
        : "not_configured";
    const push = fcm === "connected" || apns === "connected" ? "connected" : "not_configured";
    return {
      postmark: isPostmarkConfigured() ? "connected" : "not_configured",
      sendgrid: isSendgridConfigured() ? "connected" : "not_configured",
      emailPrimary: primaryEmailProvider(),
      push,
      pushDetail: { fcm, apns },
      sms: isSmsConfigured() ? "connected" : "not_configured",
      // Channel registry snapshot — documents every channel as
      // first-class (real vs descoped) so SMS is never a silent stub.
      channels: snapshotChannelStatus(),
    };
  });

  // Sprint 12.7 — outbound push fan-out, durable retry mirroring the
  // email outbox pattern. Bodies pass through the router to FCM/APNs.
  app.post(
    "/api/comms/push/send",
    {
      preHandler: requireAdmin,
      schema: {
        body: {
          type: "object",
          required: ["targets", "message"],
          properties: {
            targets: {
              type: "array",
              items: {
                type: "object",
                required: ["token", "kind"],
                properties: {
                  token: { type: "string" },
                  kind: { type: "string", enum: ["fcm", "apns"] },
                  topic: { type: "string" },
                },
              },
            },
            message: {
              type: "object",
              properties: {
                title: { type: "string" },
                body: { type: "string" },
                data: { type: "object", additionalProperties: { type: "string" } },
                collapseId: { type: "string" },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { targets, message } = request.body as any;
      const user = (request as any).user;
      try {
        const { deviceTokens, users } = await import("@aivo/db");
        const { and, eq, inArray } = await import("drizzle-orm");
        const registered = await db.select({ userId: deviceTokens.userId, token: deviceTokens.token, tenantId: users.tenantId }).from(deviceTokens).innerJoin(users, eq(users.id, deviceTokens.userId)).where(inArray(deviceTokens.token, targets.map((t: any) => t.token)));
        if (registered.length !== new Set(targets.map((t: any) => t.token)).size || (user.role !== "PLATFORM_ADMIN" && registered.some((r: any) => r.tenantId !== user.tenantId))) return reply.code(403).send({ error: "push_recipient_scope_denied" });
        const deliveries = [];
        const tenantOfUser = new Map<string, string | null>(registered.map((r: any) => [r.userId, r.tenantId ?? null]));
        for (const id of tenantOfUser.keys()) {
          const delivery = await pushToUser(db, id, message);
          deliveries.push(delivery);
          // X28 (same class as POST /api/comms/push): an admin push fan-out
          // wrote no audit row when it succeeded. One row per user pushed
          // to, filed under that user's tenant (users.tenant_id, read
          // above), naming the admin who sent it.
          await emitCommsAudit({
            db,
            request,
            eventType: delivery.status === "provider_accepted" ? "NOTIFICATION_SENT" : ["queued", "deferred"].includes(delivery.status) ? "NOTIFICATION_QUEUED" : delivery.status === "suppressed" ? "NOTIFICATION_SKIPPED" : "NOTIFICATION_FAILED",
            tenantId: tenantOfUser.get(id) ?? null,
            userId: id,
            details: {
              actorId: typeof user?.sub === "string" ? user.sub : null,
              actorRole: user?.role ?? null,
              channel: "push",
              template: "fanout",
              devices: delivery.devices,
              sent: delivery.sent,
              pruned: delivery.pruned,
              status: delivery.status,
              reason: delivery.reason,
            },
          });
        }
        return { deliveries, sent: deliveries.reduce((n, d) => n + d.sent, 0) };
      } catch (err: any) {
        logger.error({ err }, "push fan-out failed");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: user?.tenantId ?? null,
          userId: user?.sub ?? null,
          details: { channel: "push", template: "fanout", error: err.message },
        });
        return reply.code(500).send({ error: "push_failed" });
      }
    },
  );

  app.post("/api/comms/public/contact", { schema: publicContactSchema }, async (request, reply) => {
    const { name, email, message, source } = request.body as any;
    try {
      const { contactSubmissions } = await import("@aivo/db");
      await db.insert(contactSubmissions).values({
        type: "contact",
        name: name || null,
        email,
        message,
        source: source || "website",
      });
      logger.info({ emailHash: hashAddress(email), source }, "Contact form submission stored");
      return { success: true };
    } catch (err: any) {
      logger.error({ err }, "Failed to store contact submission");
      return reply.code(500).send({ error: "Failed to submit contact form" });
    }
  });

  // Public intake (discovery demo request / partner enquiry). The form mints one
  // idempotencyKey per mount and resends it on every retry. C12: the intake is
  // the sales authority — `recordIntakeLead` (@aivo/db) commits the visitor
  // receipt (contact_submissions), the canonical lead (lead_submissions,
  // type discovery|partner, keyed by contact_submission_id) and the durable
  // CRM handoff event (adaptive_event_outbox, drained by admin-svc) in ONE
  // transaction. The UNIQUE partial index on (type, idempotency_key) turns a
  // replay into a 23505 that rolls the whole write back; the existing receipt
  // then answers: same normalized payload → the ORIGINAL reference with
  // duplicate:true; a DIFFERENT payload under the same key → 409 with the
  // original reference and a correction path (resubmit with a fresh key) —
  // never a second lead, never a silently reused receipt, never a 500. The
  // reference is the visitor's receipt; received is not booked.
  const storePublicIntake = async (
    type: "demo_request" | "partner_enquiry",
    body: any,
    reply: any,
  ) => {
    const { name, email, company, role, schoolSize, message, source, idempotencyKey } = body;
    const { recordIntakeLead } = await import("@aivo/db");
    try {
      const result = await recordIntakeLead(db, {
        type,
        name,
        email,
        company,
        role,
        schoolSize,
        message,
        source: source || "website",
        idempotencyKey: idempotencyKey || null,
      });
      if (result.outcome === "created") {
        logger.info(
          {
            type,
            reference: result.reference,
            leadId: result.leadId,
            leadType: result.leadType,
            handoffEnqueued: result.handoffEnqueued,
            source: source || "website",
          },
          "Public intake stored",
        );
        return { success: true, reference: result.reference, duplicate: false };
      }
      if (result.outcome === "duplicate") {
        logger.info({ type, reference: result.reference }, "Public intake replay answered");
        return { success: true, reference: result.reference, duplicate: true };
      }
      logger.warn({ type, reference: result.reference }, "Public intake replay refused: payload changed");
      return reply.code(409).send({
        error: "idempotency_conflict",
        reference: result.reference,
        correction: "resubmit_with_new_key",
      });
    } catch (err: any) {
      logger.error({ err, type }, "Failed to store public intake");
      return reply.code(500).send({ error: "Failed to submit request" });
    }
  };

  app.post(
    "/api/comms/public/demo-request",
    { schema: publicDemoRequestSchema },
    async (request, reply) => storePublicIntake("demo_request", request.body, reply),
  );

  app.post(
    "/api/comms/public/partner-enquiry",
    { schema: publicPartnerEnquirySchema },
    async (request, reply) => storePublicIntake("partner_enquiry", request.body, reply),
  );

  app.post(
    "/api/comms/public/newsletter",
    { schema: publicNewsletterSchema },
    async (request, reply) => {
      const { email, source } = request.body as any;
      try {
        const { contactSubmissions } = await import("@aivo/db");
        await db.insert(contactSubmissions).values({
          type: "newsletter",
          email,
          source: source || "footer",
        });
        logger.info({ emailHash: hashAddress(email) }, "Newsletter signup stored");
        return { success: true };
      } catch (err: any) {
        logger.error({ err }, "Failed to store newsletter signup");
        return reply.code(500).send({ error: "Failed to subscribe" });
      }
    },
  );

  // Sends a subscription confirmation email via Postmark.
  // Called by admin-svc after persisting the newsletter lead — internal-key
  // auth matches all other /internal/* endpoints.
  app.post(
    "/api/comms/internal/newsletter-confirm",
    { schema: internalNewsletterConfirmSchema },
    async (request, reply) => {
      // Shared-secret check accepting EITHER env name (INTERNAL_SERVICE_TOKEN /
      // INTERNAL_SERVICE_KEY) — the strict KEY-only comparison silently 401'd
      // every dispatch from a sender configured with only the TOKEN name.
      if (!matchesInternalServiceToken(request.headers["x-internal-key"])) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const { to } = (request.body as any) || {};
      if (!to) {
        return reply.code(400).send({ error: "to is required" });
      }
      if (!isConfigured()) {
        const blocked = emailProviderUnconfigured(reply);
        if (blocked) return blocked;
        logger.warn({ toHash: hashAddress(to) }, "Newsletter confirm requested but email not configured (dev mode)");
        return { status: "dev_mode" };
      }
      const rendered = renderTemplate("newsletter_confirmation", withUnsubscribeLink("newsletter_confirmation", to, {}));
      try {
        const result = await sendEmail({
          to,
          subject: rendered.subject,
          htmlBody: rendered.html,
          textBody: rendered.text,
          tag: "newsletter_confirmation",
        });
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_SENT",
          tenantId: null,
          resourceId: result.messageId ?? null,
          details: { channel: "email", template: "newsletter_confirmation", to, status: result.status },
        });
        return { status: result.status, messageId: result.messageId };
      } catch (err: any) {
        logger.error({ err, toHash: hashAddress(to) }, "Failed to send newsletter confirmation email");
        await emitCommsAudit({
          db,
          request,
          eventType: "NOTIFICATION_FAILED",
          tenantId: null,
          details: { channel: "email", template: "newsletter_confirmation", to, error: err.message },
        });
        // Fail-soft: subscription is already stored; email failure is non-fatal.
        return { status: "failed" };
      }
    },
  );

  // Outbox health snapshot. Used by the admin console + readiness probes
  // to surface a growing dead_letter or pending backlog.
  app.get("/api/comms/outbox/stats", { preHandler: requireAdmin }, async (_req, reply) => {
    try {
      const counts = await getOutboxCounts(db);
      return { counts };
    } catch (err: any) {
      logger.error({ err }, "failed to read email outbox counts");
      return reply.code(500).send({ error: "outbox_stats_failed" });
    }
  });
}
