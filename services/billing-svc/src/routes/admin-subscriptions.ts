/**
 * Platform-admin subscription provisioning.
 *
 *   POST /api/billing/admin/subscriptions/create
 *
 * Lets a PLATFORM_ADMIN provision (or upgrade) a tenant's entitlement directly
 * from the control plane: set `tenants.licensing_tier` + `tenants.seat_limit`
 * and insert an ACTIVE `subscriptions` row. This is the same money/seat write
 * the coupon-redeem and pilot-provision paths use, so the three entry points can
 * never drift — it routes through `provisionTenantEntitlement` inside one
 * transaction.
 *
 * Auth: bearer PLATFORM_ADMIN (same `requireAuth` + `isPlatform` shape as the
 * seat routes) AND a fresh step-up grant scoped `config:update` (delegated to
 * identity-svc's shared single-use jti store, exactly like the seat plan-change
 * route). When the step-up rollout flag is off, identity returns
 * `{ valid:true, skipped:true }` and we proceed. The mutation is audited as
 * `billing.subscription.created`.
 *
 * B15 (G-033) — support can find and revoke a subscription without DB access:
 *
 *   GET  /api/billing/admin/subscriptions?email=&tenantId=&cursor=
 *   POST /api/billing/admin/subscriptions/:id/revoke
 *
 * Both authorize through the shared RBAC registry (`requirePlatformPermission`):
 * search needs `billing:read`, revoke needs `billing:manage` — the
 * `billing.mutate` high-risk operation — plus a fresh `config:update` step-up
 * grant, refused with 428 so the console's step-up dialog can retry.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type Stripe from "stripe";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
  HIGH_RISK_OPERATIONS,
} from "@aivo/security";
import { invoices, subscriptions, tenants, users } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { provisionTenantEntitlement } from "../lib/provision-tenant.js";
import { Permission, requirePlatformPermission } from "../lib/platform-authz.js";
import { revokePlanSubscription, type PlanRevocationReason } from "../lib/plan-revocation.js";
import { getStripe, StripeNotConfiguredError } from "../lib/stripe.js";
import {
  adminCreateSubscriptionSchema,
  adminRevokeSubscriptionSchema,
  adminSearchSubscriptionsSchema,
} from "./schemas.js";

const log = createLogger("billing-svc.admin-subscriptions");

const IS_PROD = process.env.NODE_ENV === "production";
const IDENTITY_URL = process.env.IDENTITY_SVC_URL || (IS_PROD ? "" : "http://localhost:3001");
const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || (IS_PROD ? "" : "aivo-internal-dev-key");


async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  let user: JWTPayload;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
  // ADR 0020 — x-aivo-active-role is a hint, never a grant.
  const activeRole = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: user.availableRoles,
  });
  if (!activeRole.ok) {
    req.log?.warn?.(
      {
        event: ACTIVE_ROLE_SPOOFING_EVENT,
        userId: user.sub,
        requested: activeRole.requested,
        granted: activeRole.granted,
      },
      "rejected x-aivo-active-role header",
    );
    reply.status(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }
  return user;
}

function isPlatform(user: JWTPayload): boolean {
  return user.role === "PLATFORM_ADMIN" || user.role === "platform_admin";
}

/**
 * Step-up gate. Delegates verification to identity-svc's `verify-internal` so
 * the single-use jti store stays authoritative across services (matches
 * seats.ts plan-change). Returns true when satisfied; otherwise replies with
 * the platform-admin BFF contract — HTTP 401 + `code:"step_up_required"` — so
 * the console opens its StepUpDialog and retries with a minted grant.
 */
async function requireStepUp(
  user: Pick<JWTPayload, "sub" | "tenantId" | "role" | "sid">,
  req: FastifyRequest,
  reply: FastifyReply,
  opts: { rejectStatus?: 401 | 428 } = {},
): Promise<boolean> {
  const token = (req.headers["x-step-up-token"] as string) || "";
  let res: Response;
  try {
    res = await fetch(`${IDENTITY_URL}/api/auth/step-up/verify-internal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": INTERNAL_KEY },
      body: JSON.stringify({
        token,
        scope: "config:update",
        callerSub: user.sub,
        // Rounds 8-9: exact context + stable-session (sid) binding; a
        // tenant-less platform caller sends null (compared ?? null).
        callerTenantId: user.tenantId ?? null,
        callerRole: user.role,
        callerSid: user.sid,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    reply.status(502).send({ error: "Step-up verifier unavailable" });
    return false;
  }
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* ignore */
  }
  if (res.ok && body?.valid) return true;
  reply.status(opts.rejectStatus ?? 401).send({
    error: "Step-up required",
    code: "step_up_required",
    scope: "config:update",
    reason: body?.reason || "unknown",
  });
  return false;
}

export function registerAdminSubscriptionRoutes(app: FastifyInstance, db: any) {
  app.post(
    "/api/billing/admin/subscriptions/create",
    { schema: adminCreateSubscriptionSchema },
    async (request, reply) => {
      const user = await requireAuth(request, reply);
      if (!user) return;
      if (!isPlatform(user)) {
        return reply.code(403).send({ error: "Only platform admins may provision subscriptions" });
      }
      if (!(await requireStepUp(user, request, reply))) return;

      const body = (request.body ?? {}) as Record<string, unknown>;
      const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
      const plan = typeof body.plan === "string" ? body.plan.trim() : "";
      const tier =
        typeof body.tier === "string" && body.tier.trim() ? body.tier.trim() : plan;
      const seatLimit =
        body.seatLimit == null
          ? null
          : Number.isFinite(Number(body.seatLimit))
            ? Number(body.seatLimit)
            : null;
      const durationDays =
        body.durationDays == null ? 365 : Number(body.durationDays);

      if (!tenantId || !plan) {
        return reply.code(400).send({ error: "missing_fields" });
      }
      if (!Number.isInteger(durationDays) || durationDays <= 0 || durationDays > 3650) {
        return reply.code(400).send({ error: "invalid_duration" });
      }
      if (seatLimit != null && (!Number.isInteger(seatLimit) || seatLimit < 1)) {
        return reply.code(400).send({ error: "invalid_seat_limit" });
      }

      // Tenant must exist — never mint an entitlement for a dangling id.
      const [tenant] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      if (!tenant) {
        return reply.code(404).send({ error: "tenant_not_found" });
      }

      let expiresAt: unknown = null;
      try {
        await db.transaction(async (tx: any) => {
          const result = await provisionTenantEntitlement(tx, {
            tenantId,
            userId: user.sub,
            plan,
            tier,
            seatLimit,
            durationDays,
            couponCode: "ADMIN-PROVISION",
            provisionedBy: "admin",
          });
          expiresAt = result.expiresAt;
        });
      } catch (err: any) {
        log.error("admin subscription provisioning failed", {
          err: err?.message ?? String(err),
          tenantId,
        });
        return reply.code(500).send({ error: "provisioning_failed" });
      }

      await emitBillingAudit(db, log, {
        eventType: "billing.subscription.created",
        tenantId,
        userId: user.sub,
        resourceId: tenantId,
        details: { plan, tier, seatLimit, durationDays, provisionedBy: "admin" },
      });

      return { ok: true, tenantId, plan, tier, seatLimit, expiresAt };
    },
  );

  registerAdminRevokeRoutes(app, db);
}

const BILLING_MUTATE = HIGH_RISK_OPERATIONS["billing.mutate"];
const SEARCH_PAGE_SIZE = 25;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RevokeReasonInput = "refund" | "fraud" | "support";
type RevokeRefundMode = "none" | "full" | "prorated";

const CANCELED_REASON_FOR: Record<RevokeReasonInput, PlanRevocationReason> = {
  refund: "refunded",
  fraud: "fraud",
  support: "support",
};

/** `jane.doe@example.com` → `j***@example.com`; never the full local part. */
export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  if (at <= 0) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

class NothingToRefundError extends Error {}

/**
 * Refund the subscription's most recent paid invoice: in full, or prorated
 * to the unused share of the current period. Idempotency-keyed per
 * (subscription, mode), so a retried revoke never refunds twice. Returns
 * null when there is nothing to refund (a trial, or a prorated refund at the
 * very end of the period).
 */
async function refundLatestInvoice(
  stripe: Stripe,
  row: any,
  mode: Exclude<RevokeRefundMode, "none">,
  reason: RevokeReasonInput,
  actorSub: string,
  now: Date,
): Promise<{ refundId: string; amountCents: number } | null> {
  const list = await stripe.invoices.list({
    subscription: row.stripeSubscriptionId,
    status: "paid",
    limit: 10,
  });
  const invoice = (list?.data ?? []).find((inv) => (inv.amount_paid ?? 0) > 0);
  if (!invoice) throw new NothingToRefundError("no paid invoice");
  const paid = invoice.amount_paid ?? 0;
  let amount = paid;
  if (mode === "prorated") {
    const start = row.currentPeriodStart ? new Date(row.currentPeriodStart).getTime() : NaN;
    const end = row.currentPeriodEnd ? new Date(row.currentPeriodEnd).getTime() : NaN;
    const fraction =
      Number.isFinite(start) && Number.isFinite(end) && end > start
        ? Math.min(1, Math.max(0, (end - now.getTime()) / (end - start)))
        : 0;
    amount = Math.floor(paid * fraction);
  }
  if (amount <= 0) return null;
  const charge = typeof invoice.charge === "string" ? invoice.charge : (invoice.charge?.id ?? null);
  const paymentIntent =
    typeof invoice.payment_intent === "string"
      ? invoice.payment_intent
      : (invoice.payment_intent?.id ?? null);
  if (!charge && !paymentIntent) throw new NothingToRefundError("invoice has no charge");
  const refund = await stripe.refunds.create(
    {
      ...(charge ? { charge } : { payment_intent: paymentIntent! }),
      amount,
      reason: reason === "fraud" ? "fraudulent" : "requested_by_customer",
      metadata: {
        aivo_subscription_id: String(row.id),
        aivo_revoke_reason: reason,
        aivo_actor: actorSub,
      },
    },
    { idempotencyKey: `aivo-admin-revoke:${row.id}:${mode}` },
  );
  return { refundId: refund.id, amountCents: amount };
}

function encodeCursor(createdAt: string, id: string): string {
  return Buffer.from(JSON.stringify({ c: createdAt, i: id })).toString("base64url");
}

function decodeCursor(raw: string): { c: string; i: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (typeof parsed?.c !== "string" || typeof parsed?.i !== "string") return null;
    if (!UUID_RE.test(parsed.i) || Number.isNaN(Date.parse(parsed.c))) return null;
    return { c: parsed.c, i: parsed.i };
  } catch {
    return null;
  }
}

function registerAdminRevokeRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/billing/admin/subscriptions",
    { schema: adminSearchSubscriptionsSchema },
    async (request, reply) => {
      const me = await requirePlatformPermission(request, reply, Permission.BillingRead);
      if (!me) return;
      const q = (request.query ?? {}) as { email?: string; tenantId?: string; cursor?: string };
      const email = typeof q.email === "string" ? q.email.trim().toLowerCase() : "";
      const tenantId = typeof q.tenantId === "string" ? q.tenantId.trim() : "";
      if (!email && !tenantId) return reply.code(400).send({ error: "filter_required" });
      if (tenantId && !UUID_RE.test(tenantId)) {
        return reply.code(400).send({ error: "invalid_tenant_id" });
      }
      const cursor = q.cursor ? decodeCursor(q.cursor) : null;
      if (q.cursor && !cursor) return reply.code(400).send({ error: "invalid_cursor" });

      const conditions = [];
      if (email) conditions.push(sql`lower(${users.email}) = ${email}`);
      if (tenantId) conditions.push(eq(subscriptions.tenantId, tenantId));
      if (cursor) {
        conditions.push(
          sql`(${subscriptions.createdAt}, ${subscriptions.id}) < (${cursor.c}::timestamp, ${cursor.i}::uuid)`,
        );
      }
      const rows = await db
        .select({
          id: subscriptions.id,
          tenantId: subscriptions.tenantId,
          email: users.email,
          plan: subscriptions.plan,
          stripeStatus: subscriptions.stripeStatus,
          status: subscriptions.status,
          currentPeriodEnd: subscriptions.currentPeriodEnd,
          provider: subscriptions.provider,
          stripeSubscriptionId: subscriptions.stripeSubscriptionId,
          canceledReason: subscriptions.canceledReason,
          disputeOpen: subscriptions.disputeOpen,
          createdAtText: sql<string>`${subscriptions.createdAt}::text`,
        })
        .from(subscriptions)
        .leftJoin(users, eq(users.id, subscriptions.userId))
        .where(and(...conditions))
        .orderBy(desc(subscriptions.createdAt), desc(subscriptions.id))
        .limit(SEARCH_PAGE_SIZE + 1);

      const page = rows.slice(0, SEARCH_PAGE_SIZE);
      const stripeIds = page
        .map((r: any) => r.stripeSubscriptionId)
        .filter((id: unknown): id is string => typeof id === "string" && id.length > 0);
      const lastInvoiceBySub = new Map<string, number>();
      if (stripeIds.length) {
        const invoiceRows = await db
          .select({
            stripeSubscriptionId: invoices.stripeSubscriptionId,
            amountDue: invoices.amountDue,
          })
          .from(invoices)
          .where(inArray(invoices.stripeSubscriptionId, stripeIds))
          .orderBy(desc(invoices.createdAt));
        for (const inv of invoiceRows) {
          if (inv.stripeSubscriptionId && !lastInvoiceBySub.has(inv.stripeSubscriptionId)) {
            lastInvoiceBySub.set(inv.stripeSubscriptionId, Number(inv.amountDue ?? 0));
          }
        }
      }

      const items = page.map((r: any) => ({
        id: r.id,
        tenantId: r.tenantId,
        ownerEmailMasked: maskEmail(r.email),
        plan: r.plan,
        status: String(r.stripeStatus ?? r.status ?? "unknown").toLowerCase(),
        currentPeriodEnd: r.currentPeriodEnd ? new Date(r.currentPeriodEnd).toISOString() : null,
        provider: r.provider ?? "stripe",
        lastInvoiceAmountCents: r.stripeSubscriptionId
          ? (lastInvoiceBySub.get(r.stripeSubscriptionId) ?? null)
          : null,
        canceledReason: r.canceledReason ?? null,
        disputeOpen: Boolean(r.disputeOpen),
      }));
      const last = page[page.length - 1];
      const nextCursor =
        rows.length > SEARCH_PAGE_SIZE && last ? encodeCursor(last.createdAtText, last.id) : null;
      return { items, nextCursor };
    },
  );

  app.post(
    "/api/billing/admin/subscriptions/:id/revoke",
    { schema: adminRevokeSubscriptionSchema },
    async (request, reply) => {
      const me = await requirePlatformPermission(request, reply, BILLING_MUTATE.permission);
      if (!me) return;
      const { id } = request.params as { id: string };
      const body = request.body as { reason: RevokeReasonInput; refund: RevokeRefundMode; note: string };
      const note = body.note.trim();
      if (!note) return reply.code(400).send({ error: "note_required" });
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "subscription_not_found" });

      const [row] = await db.select().from(subscriptions).where(eq(subscriptions.id, id)).limit(1);
      if (!row) return reply.code(404).send({ error: "subscription_not_found" });
      const alreadyCanceled =
        row.canceledReason != null ||
        String(row.stripeStatus ?? "").toLowerCase() === "canceled" ||
        row.status === "CANCELLED";
      if (alreadyCanceled) {
        return reply.code(409).send({
          error: "already_canceled",
          subscriptionId: row.id,
          canceledReason: row.canceledReason ?? null,
        });
      }
      if ((row.provider ?? "stripe") !== "stripe" || !row.stripeSubscriptionId) {
        // Store-billed plans are refunded and cancelled by Apple/Google; a
        // local-only revoke would be undone by the store's next notification.
        return reply.code(422).send({ error: "provider_not_supported", provider: row.provider });
      }

      // Checked after the cheap refusals so a 404/409 never burns the
      // operator's single-use step-up grant.
      if (!(await requireStepUp(me as any, request, reply, { rejectStatus: 428 }))) return;

      let stripe: Stripe;
      try {
        stripe = getStripe();
      } catch (err) {
        if (err instanceof StripeNotConfiguredError) {
          return reply.code(503).send({ error: "stripe_not_configured" });
        }
        throw err;
      }

      const reason = body.reason;
      const refundMode = body.refund;
      const now = new Date();
      let refund: { refundId: string; amountCents: number } | null = null;
      let outcome;
      try {
        outcome = await db.transaction(async (tx: any) =>
          revokePlanSubscription(tx, log, {
            row,
            reason: CANCELED_REASON_FOR[reason],
            source: "admin",
            eventTime: now,
            stripe,
            actorUserId: me.sub,
            beforeCancel: async () => {
              if (refundMode === "none") return;
              try {
                refund = await refundLatestInvoice(stripe, row, refundMode, reason, me.sub, now);
              } catch (err) {
                if (!(err instanceof NothingToRefundError)) throw err;
              }
            },
            details: () => ({
              note,
              requestedReason: reason,
              refundMode,
              actorRole: me.role,
              actorEmail: me.email ?? null,
              refundId: refund?.refundId ?? null,
              refundAmountCents: refund?.amountCents ?? null,
            }),
          }),
        );
      } catch (err: any) {
        log.error("admin revoke failed", {
          subscriptionId: row.id,
          err: err?.message ?? String(err),
        });
        return reply.code(502).send({
          error: "provider_error",
          message:
            "Stripe refused the refund or cancellation; local access is unchanged. Retrying is safe (the refund is idempotent).",
        });
      }
      if (!outcome.revoked) {
        return reply.code(409).send({ error: "already_canceled", subscriptionId: row.id });
      }
      const issued = refund as { refundId: string; amountCents: number } | null;
      return {
        subscriptionId: row.id as string,
        status: "canceled" as const,
        refundId: issued?.refundId ?? null,
        entitlementsRevoked: outcome.entitlementsRevoked,
      };
    },
  );
}
