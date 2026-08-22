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
import nodeCrypto from "node:crypto";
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
import { adminCreateSubscriptionSchema } from "./schemas.js";

const log = createLogger("billing-svc.admin-subscriptions");

const IS_PROD = process.env.NODE_ENV === "production";
const IDENTITY_URL = process.env.IDENTITY_SVC_URL || (IS_PROD ? "" : "http://localhost:3001");
const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || (IS_PROD ? "" : "aivo-internal-dev-key");


/** sha256 hex of the raw bearer (round 8 step-up session binding). */
function sha256OfBearer(authorizationHeader: unknown): string {
  const raw = String(authorizationHeader || "");
  const token = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
  return nodeCrypto.createHash("sha256").update(token).digest("hex");
}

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
  user: JWTPayload,
  req: FastifyRequest,
  reply: FastifyReply,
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
        // Round 8: exact context + session binding.
        callerTenantId: user.tenantId,
        callerRole: user.role,
        callerBearerSha256: sha256OfBearer(req.headers.authorization),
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
  reply.status(401).send({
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
}
