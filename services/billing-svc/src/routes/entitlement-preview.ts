/**
 * F7 — entitlement-effect preview.
 *
 *   POST /api/billing/admin/tenants/:tenantId/entitlement-preview
 *
 * Called by admin-svc (service identity, `x-service-token` +
 * `x-internal-service`, audience billing-svc) before a school-deployment
 * review records a paid or destructive outcome, or by a FINANCE /
 * PLATFORM_ADMIN operator holding `billing:read`. SUPPORT / SALES / tenant
 * tokens never pass. Pure read: the computation in lib/entitlement-preview
 * runs over the tenant's current entitlement rows and NOTHING is written —
 * every entitlement write stays on the existing provision / seat /
 * subscription routes.
 *
 * Response: `{ before, after, learnersAffected (count), accessLossAt,
 * retentionRule, destructive, warnings[], digest, asOf, source }`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { sql } from "drizzle-orm";
import { Permission, Role, hasEffectivePermission, resolveServiceIdentity, verifyJWT, type JWTPayload } from "@aivo/security";
import {
  ENTITLEMENT_PREVIEW_SOURCE,
  computeEntitlementPreview,
  validatePreviewBody,
  type EntitlementRows,
  type FieldIssue,
} from "../lib/entitlement-preview.js";
import { billingRouteLog } from "../lib/route-log.js";
import { requireBillingSupportReason } from "../lib/support-read.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PREVIEW_ROLES = new Set<string>([Role.FINANCE, Role.PLATFORM_ADMIN]);

type Rows = { rows?: Array<Record<string, any>> } | Array<Record<string, any>>;
const asRows = (r: Rows): Array<Record<string, any>> => (Array.isArray(r) ? r : (r.rows ?? []));

function fail(reply: FastifyReply, status: number, code: string, message: string, fields?: FieldIssue[]) {
  return reply.code(status).send({ error: { code, message, retryable: false, ...(fields && fields.length ? { fields } : {}) } });
}

/** Service identity (admin-svc) or a FINANCE / PLATFORM_ADMIN operator with billing:read. */
async function requirePreviewCaller(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<{ actorId: string; user?: JWTPayload } | null> {
  const service = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "billing-svc" });
  if (service.kind === "service") return { actorId: service.identity.actorId };
  if (service.kind === "invalid") {
    fail(reply, 401, "UNAUTHORIZED", `service token rejected: ${service.reason}`);
    return null;
  }
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    fail(reply, 401, "UNAUTHORIZED", "missing bearer token or service identity");
    return null;
  }
  let payload: { sub?: string; role?: string; permissions?: string[]; tenantId?: string };
  try {
    payload = (await verifyJWT(auth.slice("Bearer ".length).trim())) as typeof payload;
  } catch {
    fail(reply, 401, "UNAUTHORIZED", "invalid token");
    return null;
  }
  if (!payload.role || !PREVIEW_ROLES.has(payload.role) || !hasEffectivePermission(payload.role as Role, payload.permissions ?? null, Permission.BillingRead)) {
    reply.code(403).send({ error: { code: "FORBIDDEN", message: "requires FINANCE or PLATFORM_ADMIN with billing.read", retryable: false, required_capability: "billing.read" } });
    return null;
  }
  return { actorId: String(payload.sub ?? "unknown"), user: payload as JWTPayload };
}

/** Read the tenant's current entitlement rows (ids and counts only). */
export async function loadEntitlementRows(db: any, tenantId: string): Promise<EntitlementRows | null> {
  const tenant = asRows(
    await db.execute(sql`SELECT id, seat_limit, licensing_tier, status FROM tenants WHERE id = ${tenantId} LIMIT 1`),
  )[0];
  if (!tenant) return null;

  const sub = asRows(
    await db.execute(sql`
      SELECT id, plan, status, stripe_status, current_period_end
      FROM subscriptions
      WHERE tenant_id = ${tenantId} AND status = 'ACTIVE'
      ORDER BY current_period_end DESC NULLS LAST, created_at DESC
      LIMIT 1
    `),
  )[0];

  const contract = asRows(
    await db.execute(sql`
      SELECT id, seat_limit, status, ends_at, grace_ends_at
      FROM enterprise_contracts
      WHERE tenant_id = ${tenantId} AND status = 'active'
      ORDER BY ends_at DESC NULLS LAST
      LIMIT 1
    `),
  )[0];

  // Seat usage: the seat pools when the tenant has them, otherwise the
  // canonical learner roster (identity-svc `learners`) — the same count the
  // pilot status surface reports as seats used.
  const pool = asRows(
    await db.execute(sql`SELECT coalesce(sum(used), 0)::int AS used, count(*)::int AS pools FROM seat_pools WHERE tenant_id = ${tenantId}`),
  )[0];
  let seatsUsed = Number(pool?.used ?? 0);
  let seatsUsedSource = "seat_pools.used";
  if (!Number(pool?.pools ?? 0)) {
    // A learner released from the district holds no seat (round 2 / R).
    const learners = asRows(
      await db.execute(
        sql`SELECT count(*)::int AS c FROM learners WHERE tenant_id = ${tenantId} AND district_released_at IS NULL`,
      ),
    )[0];
    seatsUsed = Number(learners?.c ?? 0);
    seatsUsedSource = "learners(count)";
  }

  return {
    tenant: {
      id: String(tenant.id),
      seatLimit: tenant.seat_limit == null ? null : Number(tenant.seat_limit),
      licensingTier: tenant.licensing_tier ?? null,
      status: tenant.status ?? null,
    },
    subscription: sub
      ? {
          id: String(sub.id),
          plan: sub.plan ?? null,
          status: sub.status ?? null,
          stripeStatus: sub.stripe_status ?? null,
          currentPeriodEnd: sub.current_period_end ?? null,
        }
      : null,
    contract: contract
      ? {
          id: String(contract.id),
          seatLimit: contract.seat_limit == null ? null : Number(contract.seat_limit),
          status: contract.status ?? null,
          endsAt: contract.ends_at ?? null,
          graceEndsAt: contract.grace_ends_at ?? null,
        }
      : null,
    seatsUsed,
    seatsUsedSource,
  };
}

export function registerEntitlementPreviewRoutes(app: FastifyInstance, db: any, deps: { now?: () => Date } = {}): void {
  const now = deps.now ?? (() => new Date());

  app.post<{ Params: { tenantId: string }; Body: Record<string, unknown> }>(
    "/api/billing/admin/tenants/:tenantId/entitlement-preview",
    async (req, reply) => {
      const caller = await requirePreviewCaller(req, reply);
      if (!caller) return;
      const { tenantId } = req.params;
      if (!UUID_RE.test(tenantId)) return fail(reply, 404, "TENANT_NOT_FOUND", "tenant not found");
      const { fields, outcome, proposed } = validatePreviewBody(req.body);
      if (fields.length > 0 || !outcome) return fail(reply, 400, "VALIDATION", "invalid preview request", fields);
      // X27 (owner accepted the recommended default on 2026-11-15): the
      // preview reads the tenant's entitlement rows, so a PLATFORM_ADMIN
      // bearer reading another tenant states an audited reason. A service
      // caller (admin-svc's school-deployment preview) is not a support read.
      if (
        caller.user &&
        !(await requireBillingSupportReason(db, req, reply, caller.user, { tenantId, resource: "entitlement_preview" }))
      )
        return;

      const rows = await loadEntitlementRows(db, tenantId);
      if (!rows) return fail(reply, 404, "TENANT_NOT_FOUND", "tenant not found");

      const preview = computeEntitlementPreview({ rows, outcome, proposed, now: now() });
      billingRouteLog.logger.info(
        { event: "billing.entitlement_preview", tenantId, outcome, destructive: preview.destructive, digest: preview.digest, actor: caller.actorId },
        "entitlement preview computed",
      );
      return reply.send({ ...preview, seatsUsedSource: rows.seatsUsedSource, source: ENTITLEMENT_PREVIEW_SOURCE });
    },
  );
}
