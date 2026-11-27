/**
 * RT-08 — create the customer tenant for a commercially authorized sales
 * order that names a new customer.
 *
 *   POST /api/admin/internal/sales/tenants
 *
 * Service-to-service only (caller `admin-svc`, audience `identity-svc`):
 * admin-svc's fulfillment worker calls it from the order's `contract` step.
 * The HUMAN gate is upstream and is the same one every platform tenant
 * creation passes: admin-svc's `POST /orders/:id/fulfillment` verified the
 * operator's `tenants.manage` capability and a fresh `district:create`
 * step-up grant (HIGH_RISK_OPERATIONS `tenant.create`) before it recorded
 * the request. The worker runs later, without a human bearer, so it cannot
 * call `POST /api/admin/create-district`; this route reuses that route's
 * helpers instead (`insertDistrictTenant`, `recordDistrictCreated`,
 * `ensureFirstAdminAvailable`, `inviteFirstDistrictAdmin`), so a sales
 * tenant is born exactly like a console-created one: a `B2B_*` tenant with
 * `settings.plan = enterprise`, a `district.created` audit row attributed
 * to the requesting operator, and a hashed single-use first-admin invite.
 *
 * Idempotent on the order id (stored as `settings.salesOrderId`, serialized
 * with a transaction-scoped advisory lock): a retried or redelivered call
 * returns the tenant it already created and never creates a second one or
 * a second invite.
 */
import type { FastifyInstance, FastifyReply } from "fastify";
import { and, eq, isNull, sql } from "drizzle-orm";
import { districtAdminInvites, tenants } from "@aivo/db";
import { resolveServiceIdentity } from "@aivo/security";
import {
  DistrictInviteDeliveryError,
  ensureFirstAdminAvailable,
  insertDistrictTenant,
  inviteFirstDistrictAdmin,
  recordDistrictCreated,
  type SponsorTenantType,
} from "../lib/district-onboarding.js";
import { identityRouteLog } from "../lib/route-log.js";

const ALLOWED_CALLERS = new Set(["admin-svc"]);
const TENANT_TYPES: readonly SponsorTenantType[] = ["B2B_DISTRICT", "B2B_NONPROFIT", "B2B_FOUNDATION"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(reply: FastifyReply, status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(status).send({ error: code, code, message, ...extra });
}

export function registerInternalSalesTenantRoutes(app: FastifyInstance, dbOverride?: unknown): void {
  const db: any = dbOverride ?? (app as any).db;

  app.post("/api/admin/internal/sales/tenants", async (req, reply) => {
    const service = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "identity-svc" });
    if (service.kind !== "service") {
      return fail(reply, 401, "service_identity_required", "service identity required");
    }
    if (!ALLOWED_CALLERS.has(service.identity.serviceName)) {
      return fail(reply, 403, "service_not_allowed", "this service may not create sales tenants");
    }

    const body = (req.body ?? {}) as Record<string, any>;
    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    const orderReference = typeof body.orderReference === "string" ? body.orderReference.slice(0, 32) : null;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const type = (body.type ?? "B2B_DISTRICT") as SponsorTenantType;
    const admin = body.firstAdmin ?? {};
    const adminName = typeof admin.name === "string" ? admin.name.trim() : "";
    const adminEmail = typeof admin.email === "string" ? admin.email.trim().toLowerCase() : "";
    const requester = body.requestedBy ?? {};
    if (!UUID_RE.test(orderId)) return fail(reply, 400, "invalid_order_id", "orderId (UUID) is required");
    if (!name || name.length > 255) return fail(reply, 400, "invalid_name", "name (1–255 characters) is required");
    if (!TENANT_TYPES.includes(type)) return fail(reply, 400, "invalid_type", `type must be one of ${TENANT_TYPES.join(", ")}`);
    if (!adminName || adminName.length > 200 || !EMAIL_RE.test(adminEmail) || adminEmail.length > 255) {
      return fail(reply, 400, "invalid_first_admin", "firstAdmin { name, email } is required");
    }
    if (typeof requester.sub !== "string" || !UUID_RE.test(requester.sub)) {
      return fail(reply, 400, "invalid_requester", "requestedBy.sub (the operator who requested fulfillment) is required");
    }
    const actor = { sub: requester.sub, email: requester.email ?? null, role: requester.role ?? null };

    type Outcome =
      | { kind: "existing"; tenant: { id: string; name: string; type: string } }
      | { kind: "created"; tenant: { id: string; name: string; type: string } }
      | { kind: "admin_unavailable"; code: string; error: string };
    let outcome: Outcome;
    try {
      outcome = await db.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`sales-tenant:${orderId}`}))`);
        const [existing] = await tx
          .select({ id: tenants.id, name: tenants.name, type: tenants.type })
          .from(tenants)
          .where(sql`${tenants.settings}->>'salesOrderId' = ${orderId}`)
          .limit(1);
        if (existing) return { kind: "existing", tenant: existing };
        const avail = await ensureFirstAdminAvailable(tx, adminEmail);
        if (!avail.ok) return { kind: "admin_unavailable", code: avail.code, error: avail.error };
        const tenant = await insertDistrictTenant(tx, {
          districtName: name,
          tenantType: type,
          extraSettings: { salesOrderId: orderId, salesOrderReference: orderReference },
        });
        await recordDistrictCreated(tx, {
          tenant,
          actor,
          clientIp: null,
          userAgent: null,
          details: { source: "sales_order", orderId, orderReference, service: service.identity.serviceName },
        });
        return { kind: "created", tenant: { id: tenant.id, name: tenant.name, type: tenant.type } };
      });
    } catch (err) {
      identityRouteLog.logger.error({ err: String(err), orderId }, "sales tenant creation failed");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
    if (outcome.kind === "admin_unavailable") {
      return fail(reply, 409, outcome.code, outcome.error, { field: "firstAdmin.email" });
    }

    // The first-admin invite, once per tenant (a replay after a crash
    // between the tenant and the invite sends it; otherwise it is skipped).
    const [openInvite] = await db
      .select({ id: districtAdminInvites.id, email: districtAdminInvites.email, expiresAt: districtAdminInvites.expiresAt })
      .from(districtAdminInvites)
      .where(and(eq(districtAdminInvites.tenantId, outcome.tenant.id), isNull(districtAdminInvites.revokedAt)))
      .limit(1);
    let invite: { id: string; email: string; expiresAt: Date | string; delivery: string; role?: string };
    const firstAdminRole =
      outcome.tenant.type === "B2B_FOUNDATION"
        ? "FOUNDATION_ADMIN"
        : outcome.tenant.type === "B2B_NONPROFIT"
          ? "NONPROFIT_ADMIN"
          : "DISTRICT_ADMIN";
    if (openInvite) {
      invite = { ...openInvite, delivery: "existing", role: firstAdminRole };
    } else {
      try {
        const r = await inviteFirstDistrictAdmin(db, {
          tenant: outcome.tenant,
          adminName,
          adminEmail,
          actor,
          clientIp: null,
          userAgent: null,
          adminRole: firstAdminRole,
        });
        invite = { ...r.invite, delivery: r.delivery.inviteUrl ? "dev_mode" : "sent", role: firstAdminRole };
      } catch (err) {
        if (!(err instanceof DistrictInviteDeliveryError)) throw err;
        // The invite row is persisted; the console's resend route
        // (POST /api/admin/district-invites/:id/resend) re-delivers it.
        invite = { ...err.invite, delivery: "failed", role: firstAdminRole };
      }
    }
    return {
      ok: true,
      created: outcome.kind === "created",
      tenant: outcome.tenant,
      invite: { id: invite.id, email: invite.email, expiresAt: new Date(invite.expiresAt).toISOString(), delivery: invite.delivery },
    };
  });
}
