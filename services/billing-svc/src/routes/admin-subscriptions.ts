import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { registerAdjustmentPolicyRoutes } from "./adjustment-policies.js";
import { RecoveryError, readRecoverySubscription, revokePlanAccess } from "../lib/subscription-recovery.js";
import { getStripe } from "../lib/stripe.js";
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
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";
import { tenants } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { provisionTenantEntitlement } from "../lib/provision-tenant.js";
import {
  adminCreateSubscriptionSchema,
  adminSubscriptionRecoverySchema,
  adminSubscriptionRevokeSchema,
} from "./schemas.js";
import { billingRouteLog } from "../lib/route-log.js";

const log = createLogger("billing-svc.admin-subscriptions");

const IS_PROD = process.env.NODE_ENV === "production";
const IDENTITY_URL = process.env.IDENTITY_SVC_URL || (IS_PROD ? "" : "http://localhost:3001");
const INTERNAL_KEY = internalSenderSecret("INTERNAL_SERVICE_KEY");


async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header", code: "missing_bearer_token" });
    return null;
  }
  let user: JWTPayload;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token", code: "invalid_token" });
    return null;
  }
  // ADR 0020 — x-aivo-active-role is a hint, never a grant.
  const activeRole = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: user.availableRoles,
  });
  if (!activeRole.ok) {
    billingRouteLog.logger.warn(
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
  user: JWTPayload,
  req: FastifyRequest,
  reply: FastifyReply,
  requireEnforced = false,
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
  if (res.ok && body?.valid && (!requireEnforced || (body.skipped !== true && typeof body.jti === "string" && body.scope === "config:update"))) return true;
  reply.status(401).send({
    error: "Step-up required",
    code: "step_up_required",
    scope: "config:update",
    reason: body?.reason || "unknown",
  });
  return false;
}

export function registerAdminSubscriptionRoutes(app: FastifyInstance, db: any) {
  registerAdjustmentPolicyRoutes(app, db, requireAuth, requireStepUp);
  app.get<{ Params: { tenantId: string; subscriptionId: string } }>("/api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery", { schema: adminSubscriptionRecoverySchema }, async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    if (!isPlatform(user) || user.imp) return reply.code(403).send({ error: "forbidden", code: "forbidden" });
    const { tenantId, subscriptionId } = request.params;
    if (![tenantId, subscriptionId].every(v => /^[0-9a-f-]{36}$/i.test(v))) return reply.code(400).send({ error: "invalid_id", code: "invalid_id" });
    const row = await readRecoverySubscription(db, tenantId, subscriptionId);
    return row ? { subscriptionId: row.id, tenantId: row.tenant_id, status: row.stripe_status ?? row.status, provider: row.provider, version: row.version, refundPerformed: false } : reply.code(404).send({ error: "subscription_not_found", code: "subscription_not_found" });
  });
  app.post<{ Params: { tenantId: string; subscriptionId: string }; Body: { reason?: string; expectedVersion?: string } }>("/api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/revoke", { schema: adminSubscriptionRevokeSchema }, async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    if (!isPlatform(user) || user.imp) return reply.code(403).send({ error: "forbidden", code: "forbidden" });
    const { tenantId, subscriptionId } = request.params;
    const key = request.headers["idempotency-key"];
    const reason = typeof request.body?.reason === "string" ? request.body.reason.trim() : "";
    const version = request.body?.expectedVersion;
    if (![tenantId, subscriptionId].every(v => /^[0-9a-f-]{36}$/i.test(v)) || typeof key !== "string" || !/^[A-Za-z0-9_.:-]{16,128}$/.test(key) || !reason || reason.length > 1000 || !version || !/^[a-f0-9]{32}$/.test(version)) return reply.code(400).send({ error: "invalid_recovery_request", code: "invalid_recovery_request" });
    if (!(await requireStepUp(user, request, reply, true))) return;
    try {
      return await revokePlanAccess(db, { tenantId, subscriptionId, actorId: user.sub, expectedVersion: version, operationKey: key, reason }, async (id, operationKey) => {
        const stripe = getStripe();
        const current = await stripe.subscriptions.retrieve(id, {}, { timeout: 10000 });
        if (current.status === "canceled") return current;
        return stripe.subscriptions.cancel(id, {}, { idempotencyKey: operationKey, timeout: 10000 });
      });
    } catch (error) {
      if (error instanceof RecoveryError) return reply.code(error.statusCode).send({ error: error.code, code: error.code });
      billingRouteLog.logger.error({ event: "subscription_recovery_unconfirmed" }, "Retry the same recovery operation to reconcile provider and access state");
      return reply.code(503).send({ error: "recovery_unconfirmed", code: "recovery_unconfirmed", retryable: true });
    }
  });
  app.post(
    "/api/billing/admin/subscriptions/create",
    { schema: adminCreateSubscriptionSchema },
    async (request, reply) => {
      const user = await requireAuth(request, reply);
      if (!user) return;
      if (!isPlatform(user)) {
        return reply
          .code(403)
          .send({ error: "Only platform admins may provision subscriptions", code: "platform_admin_required" });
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
        return reply.code(400).send({ error: "missing_fields", code: "missing_fields" });
      }
      if (!Number.isInteger(durationDays) || durationDays <= 0 || durationDays > 3650) {
        return reply.code(400).send({ error: "invalid_duration", code: "invalid_duration" });
      }
      if (seatLimit != null && (!Number.isInteger(seatLimit) || seatLimit < 1)) {
        return reply.code(400).send({ error: "invalid_seat_limit", code: "invalid_seat_limit" });
      }

      // Tenant must exist — never mint an entitlement for a dangling id.
      const [tenant] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      if (!tenant) {
        return reply.code(404).send({ error: "tenant_not_found", code: "tenant_not_found" });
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
        return reply.code(500).send({ error: "provisioning_failed", code: "provisioning_failed" });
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
}
