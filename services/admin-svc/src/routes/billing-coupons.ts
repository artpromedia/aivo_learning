/**
 * Platform-admin coupon proxy.
 *
 * billing-svc owns `billing_coupons` (the canonical store) and all coupon
 * validation, audit, and metrics. admin-svc is the BFF the admin app talks to,
 * so these routes simply forward platform-admin coupon CRUD to billing-svc with
 * the caller's Bearer token. We keep a single source of truth: no coupon
 * business logic lives here.
 *
 *   GET    /api/admin-svc/billing/coupons                    -> billing-svc list
 *   GET    /api/admin-svc/billing/coupons/analytics          -> billing-svc analytics
 *   GET    /api/admin-svc/billing/coupons/:code              -> billing-svc detail
 *   GET    /api/admin-svc/billing/coupons/:code/redemptions  -> billing-svc ledger
 *   POST   /api/admin-svc/billing/coupons                    -> billing-svc create
 *   POST   /api/admin-svc/billing/coupons/bulk               -> billing-svc bulk-generate
 *   DELETE /api/admin-svc/billing/coupons/:code              -> billing-svc disable
 *
 * Reads require the billing.read capability and mutations billing.manage
 * (canonical platform policy — Finance holds both); the
 * upstream billing-svc enforces the same, so non-platform roles get 403 at
 * both hops.
 *
 * Coupon create and bulk create also carry the caller's `Idempotency-Key`
 * and `x-step-up-token` to billing-svc, which requires both (D18 T14) and
 * owns their validation. This hop adds neither and checks neither: a
 * request without them gets billing-svc's own 428 or 401.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { requireCapability } from "../lib/auth.js";
import { logAuditEvent } from "./audit.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

const IS_PROD = process.env.NODE_ENV === "production";

function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`admin-svc: ${name} must be set in production`);
  return devDefault;
}

const BILLING_URL = requireUrl("BILLING_SVC_URL", "http://localhost:3009");

/**
 * The two request headers billing-svc requires on coupon create and bulk
 * create. They are the only caller headers besides the bearer that cross
 * this hop, and only on those two routes.
 */
const COUPON_WRITE_HEADERS = ["idempotency-key", "x-step-up-token"] as const;

/** The coupon-write headers the caller actually sent, unchanged. */
function couponWriteHeaders(req: FastifyRequest): Record<string, string> {
  const forwarded: Record<string, string> = {};
  for (const name of COUPON_WRITE_HEADERS) {
    const value = req.headers[name];
    if (typeof value === "string" && value.length > 0) forwarded[name] = value;
  }
  return forwarded;
}

async function proxyToBilling(
  req: FastifyRequest,
  reply: FastifyReply,
  downstreamPath: string,
  method: "GET" | "POST" | "DELETE",
  body?: unknown,
  forwardedHeaders: Record<string, string> = {},
): Promise<void> {
  const url = new URL(downstreamPath, BILLING_URL);
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        ...forwardedHeaders,
        authorization: (req.headers.authorization as string) ?? "",
        // Only claim a JSON body when one is actually sent: Fastify parses
        // DELETE bodies whenever content-type is set, so a body-less DELETE
        // with this header is rejected as FST_ERR_CTP_EMPTY_JSON_BODY —
        // which made the coupon-disable proxy path unusable (caught by the
        // release-certification billing journey).
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
  } catch (e: unknown) {
    adminRouteLog.logger.error(
      { err: (e as Error)?.message, downstreamPath },
      "billing-svc coupon proxy failed",
    );
    return reply.status(502).send({ error: "upstream_unavailable" });
  }

  // Pass billing-svc's status + body through verbatim so the admin app can map
  // the canonical error codes (invalid_code, invalid_discount, duplicate_code,
  // *_missing_* …) to friendly messages.
  reply.status(res.status);
  const ct = res.headers.get("content-type");
  if (ct) reply.header("content-type", ct);
  return reply.send(await res.text());
}

export function registerBillingCouponRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/admin-svc/billing/coupons", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    if (!(await requireCapability(req, reply, "billing.read"))) return;
    return proxyToBilling(req, reply, "/api/billing/admin/coupons", "GET");
  });

  app.get("/api/admin-svc/billing/coupons/analytics", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    if (!(await requireCapability(req, reply, "billing.read"))) return;
    return proxyToBilling(req, reply, "/api/billing/admin/coupons/analytics", "GET");
  });

  app.get("/api/admin-svc/billing/coupons/:code", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    if (!(await requireCapability(req, reply, "billing.read"))) return;
    const { code } = req.params as { code: string };
    return proxyToBilling(
      req,
      reply,
      `/api/billing/admin/coupons/${encodeURIComponent(code)}`,
      "GET",
    );
  });

  app.get("/api/admin-svc/billing/coupons/:code/redemptions", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    if (!(await requireCapability(req, reply, "billing.read"))) return;
    const { code } = req.params as { code: string };
    return proxyToBilling(
      req,
      reply,
      `/api/billing/admin/coupons/${encodeURIComponent(code)}/redemptions`,
      "GET",
    );
  });

  app.post("/api/admin-svc/billing/coupons", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const me = await requireCapability(req, reply, "billing.manage");
    if (!me) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === "string" ? body.code.trim() : null;
    await proxyToBilling(req, reply, "/api/billing/admin/coupons", "POST", body, couponWriteHeaders(req));
    // BFF audit row: billing-svc itself emits the canonical
    // billing.coupon.created event on its own audit stream; this row records
    // the admin-app actor on admin_audit_log so the platform-admin trail also
    // shows "who created which coupon" (SOC2 evidence).
    await logAuditEvent(db, {
      action: "billing.coupon.created",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "billing_coupon",
      resourceId: code ?? undefined,
      details: {
        code,
        upstreamStatus: reply.statusCode,
        upstreamOk: reply.statusCode >= 200 && reply.statusCode < 300,
      },
    });
  });

  app.post("/api/admin-svc/billing/coupons/bulk", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const me = await requireCapability(req, reply, "billing.manage");
    if (!me) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    await proxyToBilling(req, reply, "/api/billing/admin/coupons/bulk", "POST", body, couponWriteHeaders(req));
    // BFF audit row (batch metadata only — never the generated codes; see the
    // POST handler comment above for the two-trail rationale).
    await logAuditEvent(db, {
      action: "billing.coupon.bulk_created",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "billing_coupon",
      resourceId: typeof body.prefix === "string" ? `bulk:${body.prefix}` : "bulk",
      details: {
        count: body.count ?? null,
        prefix: body.prefix ?? null,
        campaign: body.campaign ?? null,
        couponType: body.couponType ?? null,
        upstreamStatus: reply.statusCode,
        upstreamOk: reply.statusCode >= 200 && reply.statusCode < 300,
      },
    });
  });

  app.delete("/api/admin-svc/billing/coupons/:code", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const me = await requireCapability(req, reply, "billing.manage");
    if (!me) return;
    const { code } = req.params as { code: string };
    await proxyToBilling(
      req,
      reply,
      `/api/billing/admin/coupons/${encodeURIComponent(code)}`,
      "DELETE",
    );
    // BFF audit row paired with billing-svc's billing.coupon.disabled emit —
    // see the POST handler comment above.
    await logAuditEvent(db, {
      action: "billing.coupon.disabled",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "billing_coupon",
      resourceId: code,
      details: {
        code,
        upstreamStatus: reply.statusCode,
        upstreamOk: reply.statusCode >= 200 && reply.statusCode < 300,
      },
    });
  });
}
