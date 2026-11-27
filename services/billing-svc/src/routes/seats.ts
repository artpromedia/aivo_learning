/**
 * District seat-pooling, rollup, allocation, invoice, and usage routes
 * (Sprint 4). All seat/MRR arithmetic is delegated to the pure helpers in
 * `../domain/seats.js`; this module is the HTTP + persistence shell.
 *
 * RBAC (see the sprint RBAC table):
 *   - summary / pool / invoices / usage : platform_admin (any tenant) or the
 *     tenant's own district/school admin.
 *   - allocate : platform_admin or the owning district_admin.
 *   - plan/change : platform_admin only, and gated by step-up MFA. Fails
 *     closed against Stripe: a tenant with a live Stripe subscription
 *     changes plan only after Stripe confirms the price swap (404 no
 *     subscription, 409 provider_price_required, 503 provider_unconfigured /
 *     provider_update_unconfirmed; none of them writes a local row). O20:
 *     an unknown planId is a 400 invalid_plan_id and an Apple or Google
 *     store-billed row is a 409 store_billed_subscription, both before any
 *     write. The Stripe-billed enterprise move is the runbook procedure in
 *     docs/deploy/stripe-live-mode.md, not this route.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { authorizeEnrollment, withEnrollmentAuthorization, certificationRequestContext } from "../lib/enrollment-qualification.js";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";
import {
  seatPools,
  seatAllocations,
  seatAllocationHistory,
  invoicesCache,
  subscriptions,
  tenants,
  schools,
  resolveSchoolRecord,
} from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { SEAT_LIST_RATE_CENTS, isStoredPlanId } from "@aivo/billing-entitlements";
import { emitBillingAudit } from "../lib/audit.js";
import {
  StripeNotConfiguredError,
  changeSubscriptionPlan,
  downloadInvoicePdf,
} from "../lib/stripe.js";
import {
  classifyEffectiveAt,
  computeArrCents,
  computeMrrCents,
  computeOverage,
  foldTimeline,
  validateTimelineCandidate,
  type TimelineMovement,
} from "../domain/seats.js";
import {
  seatSummarySchema,
  seatPoolSchema,
  allocateSeatsSchema,
  listInvoicesCacheSchema,
  getInvoicePdfSchema,
  usageSeriesSchema,
  changePlanSchema,
} from "./schemas.js";
import { billingRouteLog } from "../lib/route-log.js";
import { requireBillingSupportReason } from "../lib/support-read.js";

const log = createLogger("billing-svc.seats");

/**
 * Per-seat list price (cents/month) by plan, for MRR/ARR rollups. The table
 * lives in @aivo/billing-entitlements (seat-rates.ts) so the sales workflow
 * prices quotes from the same number; a pool may override it via
 * `seat_pools.metadata.perSeatCents`.
 */
const PLAN_SEAT_RATE_CENTS: Readonly<Record<string, number>> = SEAT_LIST_RATE_CENTS;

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
        tenantId: user.tenantId,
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

import {
  assignLearnerEnterpriseSeat,
  reassignLearnerEnterpriseSeat,
  reviewSeatRequest,
  revokeLearnerEnterpriseSeat,
} from "../lib/enterprise-seats.js";
import { resolveServiceIdentity } from "@aivo/security";

function isPlatform(user: JWTPayload): boolean {
  return user.role === "PLATFORM_ADMIN" || user.role === "platform_admin";
}
function isDistrictOrSponsorAdmin(user: JWTPayload): boolean {
  const r = String(user.role ?? "").toUpperCase();
  return r === "DISTRICT_ADMIN" || r === "FOUNDATION_ADMIN" || r === "NONPROFIT_ADMIN";
}

/** Read access: platform sees any tenant; everyone else only their own. */
function ensureOwnTenant(user: JWTPayload, tenantId: string, reply: FastifyReply): boolean {
  if (isPlatform(user) || user.tenantId === tenantId) return true;
  reply.status(403).send({ error: "Access denied" });
  return false;
}

/** Allocate access: platform, or the owning district / foundation / nonprofit admin (J1.3). */
function ensureAllocator(user: JWTPayload, tenantId: string, reply: FastifyReply): boolean {
  if (isPlatform(user)) return true;
  if (isDistrictOrSponsorAdmin(user) && user.tenantId === tenantId) return true;
  reply
    .status(403)
    .send({ error: "Only platform or the owning organization admin may allocate seats" });
  return false;
}

const IS_PROD = process.env.NODE_ENV === "production";
const IDENTITY_URL = process.env.IDENTITY_SVC_URL || (IS_PROD ? "" : "http://localhost:3001");
const INTERNAL_KEY = internalSenderSecret("INTERNAL_SERVICE_KEY");

/**
 * Step-up gate for plan changes. Delegates to identity-svc's
 * `verify-internal` so the single-use jti store is shared (matches
 * admin-svc/evidence.ts). Scope `config:update` covers billing-plan
 * mutation. When the step-up flag is off identity returns
 * `{ valid:true, skipped:true }` and we proceed.
 */
async function requirePlanChangeStepUp(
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
  const reason = body?.reason || "unknown";
  reply.status(res.status === 401 ? 401 : 403).send({
    error: "Step-up rejected",
    code: "STEP_UP_REQUIRED",
    scope: "config:update",
    reason,
  });
  return false;
}

async function loadSubscription(db: any, tenantId: string) {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Load the pool row for a district, synthesizing a zero-allocation pool
 * from `tenants.seat_limit` when none has been provisioned yet so the
 * summary/pool endpoints always return a coherent shape.
 */
async function loadPool(db: any, tenantId: string) {
  const rows = await db.select().from(seatPools).where(eq(seatPools.tenantId, tenantId)).limit(1);
  if (rows[0]) return rows[0];
  const [tenant] = await db
    .select({ seatLimit: tenants.seatLimit })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  const sub = await loadSubscription(db, tenantId);
  return {
    id: null,
    tenantId,
    // Seat pools are the B2B/Enterprise path; default an un-provisioned
    // synthetic pool to the enterprise plan.
    planId: sub?.plan ?? "enterprise",
    total: tenant?.seatLimit ?? 0,
    allocated: 0,
    used: 0,
    hardCap: null,
    metadata: {},
    synthetic: true,
  };
}

/**
 * The pool's COMMITTED movement log as timeline movements: everything that
 * still binds capacity (effective + pending future-dated rows), excluding
 * superseded, cancelled, and failed rows. `sequence` carries the allocation
 * version so same-instant movements fold deterministically.
 */
async function loadTimeline(db: any, poolId: string | null): Promise<TimelineMovement[]> {
  if (!poolId) return [];
  const rows = await db.select().from(seatAllocations).where(eq(seatAllocations.poolId, poolId));
  return rows
    .filter(
      (r: any) => r.status !== "superseded" && r.status !== "cancelled" && r.status !== "failed",
    )
    .map((r: any) => ({
      id: r.id,
      from: r.fromTenantId ?? null,
      to: r.toTenantId,
      count: r.count,
      effectiveAt: (r.effectiveAt instanceof Date
        ? r.effectiveAt
        : new Date(r.effectiveAt)
      ).toISOString(),
      sequence: r.version ?? 0,
    }));
}

/**
 * RT-06: a seat allocation destination must be a SCHOOL of the pool's
 * district, resolved server-side through the canonical school records —
 * never an arbitrary tenant id. Membership holds when the id resolves via
 * `resolveSchoolRecord` (canonical schools row, explicit school-tenant
 * alias, or a legacy B2B_SCHOOL tenant) AND the resolved campus belongs to
 * the district tenant (`schools.tenant_id`, or the alias/campus record
 * naming the district as owner). The district tenant itself is never a
 * destination, and ids that resolve to nothing — family tenants, other
 * districts, random uuids — fail closed.
 */
async function schoolBelongsToDistrict(
  db: any,
  districtTenantId: string,
  candidateTenantId: string,
): Promise<boolean> {
  if (!candidateTenantId || candidateTenantId === districtTenantId) return false;
  const rec = await resolveSchoolRecord(db, candidateTenantId);
  if (!rec) return false;
  if (rec.tenantId === districtTenantId) return true;
  // A legacy sole-campus school tenant whose canonical schools row is owned
  // by the district (post-0234 backfill linkage).
  const [school] = await db
    .select({ tenantId: schools.tenantId })
    .from(schools)
    .where(eq(schools.id, rec.schoolId))
    .limit(1);
  return school?.tenantId === districtTenantId;
}

export function registerSeatRoutes(app: FastifyInstance, db: any) {
  // ── GET summary ────────────────────────────────────────────────────────────
  app.get(
    "/api/billing/:tenantId/summary",
    { schema: seatSummarySchema },
    async (request, reply) => {
      const user = await requireAuth(request, reply);
      if (!user) return;
      const { tenantId } = request.params as { tenantId: string };
      if (!ensureOwnTenant(user, tenantId, reply)) return;
      // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
      if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "seat_summary" }))) return;

      const [pool, sub] = await Promise.all([
        loadPool(db, tenantId),
        loadSubscription(db, tenantId),
      ]);
      const perSeat =
        (pool.metadata as any)?.perSeatCents ?? PLAN_SEAT_RATE_CENTS[pool.planId] ?? 0;
      const mrrCents = computeMrrCents([
        {
          amountCents: perSeat,
          interval: "month",
          quantity: Math.max(0, pool.total),
          status: (sub?.stripeStatus ?? sub?.status ?? "active").toLowerCase(),
        },
      ]);
      return {
        tenantId,
        plan: pool.planId,
        status: (sub?.stripeStatus ?? sub?.status ?? "active").toLowerCase(),
        renewalDate: sub?.currentPeriodEnd?.toISOString?.() ?? null,
        seats: { total: pool.total, allocated: pool.allocated, used: pool.used },
        mrrCents,
        arrCents: computeArrCents([
          {
            amountCents: perSeat,
            interval: "month",
            quantity: Math.max(0, pool.total),
            status: (sub?.stripeStatus ?? sub?.status ?? "active").toLowerCase(),
          },
        ]),
        currency: "usd",
      };
    },
  );

  // ── GET pool + per-child allocations ────────────────────────────────────────
  app.get("/api/billing/:tenantId/pool", { schema: seatPoolSchema }, async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    const { tenantId } = request.params as { tenantId: string };
    if (!ensureOwnTenant(user, tenantId, reply)) return;
    // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
    if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "seat_pool" }))) return;

    const pool = await loadPool(db, tenantId);
    const timeline = await loadTimeline(db, pool.id);
    const now = new Date();
    const nowFold = foldTimeline(pool.total, timeline, now);
    // The FULL committed schedule (future movements included) answers "how
    // much is promised": future committed capacity is reserved, not free.
    const horizonFold = foldTimeline(pool.total, timeline);
    const allocatedNow = Object.values(nowFold.state.perSchool).reduce((s, v) => s + v, 0);
    const allocatedAtHorizon = Object.values(horizonFold.state.perSchool).reduce(
      (s, v) => s + v,
      0,
    );
    const pending = timeline.filter((m) => classifyEffectiveAt(m.effectiveAt, now) === "future");

    return {
      pool: {
        tenant_id: pool.tenantId,
        plan_id: pool.planId,
        total: pool.total,
        allocated: pool.id ? allocatedNow : pool.allocated,
        // RT-03/E7: committed-but-not-yet-effective capacity, and what is
        // actually still grantable once every promise is honored.
        future_committed: Math.max(0, allocatedAtHorizon - allocatedNow),
        available: Math.max(0, pool.total - allocatedAtHorizon),
        used: pool.used,
        hard_cap: pool.hardCap ?? null,
      },
      allocations: Object.entries(nowFold.state.perSchool).map(([childTenantId, allocated]) => ({
        tenant_id: childTenantId,
        allocated,
      })),
      pending: pending.map((m) => ({
        from_tenant_id: m.from,
        to_tenant_id: m.to,
        count: m.count,
        effective_at: m.effectiveAt,
      })),
      // Committed rows the timeline replay can no longer apply — surfaced
      // for reconciliation, never silently dropped (RT-03).
      exceptions: horizonFold.rejected.map((r) => ({
        allocation_id: r.id ?? null,
        reason: r.reason,
        from_tenant_id: r.movement.from,
        to_tenant_id: r.movement.to,
        count: r.movement.count,
        effective_at: r.movement.effectiveAt,
      })),
    };
  });

  // ── POST allocate ───────────────────────────────────────────────────────────
  app.post(
    "/api/billing/:tenantId/allocate",
    { schema: allocateSeatsSchema },
    async (request, reply) => {
      const user = await requireAuth(request, reply);
      if (!user) return;
      const { tenantId } = request.params as { tenantId: string };
      if (!ensureAllocator(user, tenantId, reply)) return;

      const body = request.body as {
        from_tenant_id?: string | null;
        to_tenant_id: string;
        count: number;
        effective_at?: string;
      };
      const effectiveAt = body.effective_at ?? new Date().toISOString();
      if (classifyEffectiveAt(effectiveAt) === "invalid") {
        return reply.code(400).send({ error: "effective_at is not a valid date" });
      }
      // RT-06: destination (and any transfer source) must resolve to a school
      // of THIS district — server-side, through the canonical school records.
      if (!(await schoolBelongsToDistrict(db, tenantId, body.to_tenant_id))) {
        return reply.code(422).send({
          error: "to_tenant_id does not resolve to a school of this district",
          code: "scope.school_not_in_district",
        });
      }
      if (body.from_tenant_id && !(await schoolBelongsToDistrict(db, tenantId, body.from_tenant_id))) {
        return reply.code(422).send({
          error: "from_tenant_id does not resolve to a school of this district",
          code: "scope.school_not_in_district",
        });
      }
      return withEnrollmentAuthorization(db, { operation: "sponsored-seat", tenantId: body.to_tenant_id, learnerId: null, planId: "enterprise", ...certificationRequestContext(user, request.headers, "sponsored-seat") }, async (db) => {

      // Ensure the pool exists (provision lazily from seat_limit).
      let pool = await db
        .select()
        .from(seatPools)
        .where(eq(seatPools.tenantId, tenantId))
        .limit(1)
        .then((r: any[]) => r[0]);
      if (!pool) {
        const synth = await loadPool(db, tenantId);
        const [created] = await db
          .insert(seatPools)
          .values({
            tenantId,
            planId: synth.planId,
            total: synth.total,
            allocated: 0,
            used: 0,
          })
          .returning();
        pool = created;
      }

      // Serialize concurrent allocations on this pool with a row lock so
      // the invariant `sum(allocations) <= pool.total` holds under the
      // 10-parallel-request concurrency test (Sprint 4 DoD).
      try {
        return await db.transaction(async (tx: any) => {
          await authorizeEnrollment(db, { operation: "sponsored-seat", tenantId: body.to_tenant_id, learnerId: null, planId: "enterprise" }, tx);
          const [locked] = await tx
            .select()
            .from(seatPools)
            .where(eq(seatPools.id, pool.id))
            .for("update");
          const timeline = await loadTimeline(tx, locked.id);

          // Version = current max for this pool + 1. Also the candidate's
          // deterministic position among same-instant movements.
          const existing = await tx
            .select({ version: seatAllocations.version })
            .from(seatAllocations)
            .where(eq(seatAllocations.poolId, locked.id))
            .orderBy(desc(seatAllocations.version))
            .limit(1);
          const version = (existing[0]?.version ?? 0) + 1;
          const isFuture = classifyEffectiveAt(effectiveAt) === "future";

          // RT-03: validate the candidate against the FULL committed
          // timeline under the pool lock — future-dated pending movements
          // reserve capacity, so a 100-seat pool refuses a second future
          // 80-seat grant even though nothing is effective yet.
          const candidate = {
            from: body.from_tenant_id ?? null,
            to: body.to_tenant_id,
            count: body.count,
            effectiveAt: new Date(effectiveAt).toISOString(),
            sequence: version,
          };
          const verdict = validateTimelineCandidate(locked.total, timeline, candidate);
          if (!verdict.ok) {
            return reply.code(409).send({
              error: "Allocation rejected",
              reason: verdict.reason,
              code: "seats.capacity_conflict",
            });
          }
          if (verdict.inconsistent.length > 0) {
            // Pre-existing committed rows the replay can no longer apply:
            // report them loudly (audit + logs); reconciliation owns repair.
            log.warn("pool timeline holds inconsistent committed allocations", {
              poolId: locked.id,
              allocationIds: verdict.inconsistent.map((r) => r.id ?? "unknown"),
            });
          }

          const [row] = await tx
            .insert(seatAllocations)
            .values({
              poolId: locked.id,
              fromTenantId: body.from_tenant_id ?? null,
              toTenantId: body.to_tenant_id,
              count: body.count,
              effectiveAt: new Date(effectiveAt),
              status: isFuture ? "pending" : "effective",
              version,
              createdBy: user.sub,
            })
            .returning();

          await tx.insert(seatAllocationHistory).values({
            allocationId: row.id,
            poolId: locked.id,
            action: "create",
            fromTenantId: body.from_tenant_id ?? null,
            toTenantId: body.to_tenant_id,
            count: body.count,
            effectiveAt: new Date(effectiveAt),
            version,
            actorId: user.sub,
            details: { future: isFuture },
          });

          // Recompute and persist materialized `allocated` for immediate moves.
          if (!isFuture) {
            const nowFold = foldTimeline(locked.total, [...timeline, candidate], new Date());
            const newAllocated = Object.values(nowFold.state.perSchool).reduce(
              (s, v) => s + v,
              0,
            );
            await tx
              .update(seatPools)
              .set({ allocated: newAllocated, updatedAt: new Date() })
              .where(eq(seatPools.id, locked.id));
          }

          await emitBillingAudit(tx, log, {
            eventType: "billing.seats.allocated",
            tenantId,
            userId: user.sub,
            resourceId: row.id,
            details: {
              from_tenant_id: body.from_tenant_id ?? null,
              to_tenant_id: body.to_tenant_id,
              count: body.count,
              effective_at: effectiveAt,
              future: isFuture,
              version,
            },
          });

          return {
            status: isFuture ? "scheduled" : "applied",
            allocation: {
              id: row.id,
              from_tenant_id: body.from_tenant_id ?? null,
              to_tenant_id: body.to_tenant_id,
              count: body.count,
              effective_at: effectiveAt,
              version,
            },
          };
        });
      } catch (err: any) {
        log.error("allocate failed", { err: err?.message ?? String(err), tenantId });
        return reply.code(500).send({ error: "Allocation failed" });
      }
      });
    },
  );

  // ── GET invoices (cache) ────────────────────────────────────────────────────
  app.get(
    "/api/billing/:tenantId/invoices",
    { schema: listInvoicesCacheSchema },
    async (request, reply) => {
      const user = await requireAuth(request, reply);
      if (!user) return;
      const { tenantId } = request.params as { tenantId: string };
      if (!ensureOwnTenant(user, tenantId, reply)) return;
      // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
      if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "invoices_cache" }))) return;
      const { from, to } = request.query as { from?: string; to?: string };

      const filters = [eq(invoicesCache.tenantId, tenantId)];
      if (from && !Number.isNaN(Date.parse(from)))
        filters.push(gte(invoicesCache.issuedAt, new Date(from)));
      if (to && !Number.isNaN(Date.parse(to)))
        filters.push(lte(invoicesCache.issuedAt, new Date(to)));

      const rows = await db
        .select()
        .from(invoicesCache)
        .where(filters.length === 1 ? filters[0] : and(...filters))
        .orderBy(desc(invoicesCache.issuedAt))
        .limit(200);
      return {
        tenantId,
        invoices: rows.map((r: any) => ({
          id: r.id,
          number: r.number,
          status: r.status,
          amountDue: (r.amountDue ?? 0) / 100,
          amountPaid: (r.amountPaid ?? 0) / 100,
          currency: r.currency,
          periodStart: r.periodStart?.toISOString?.() ?? null,
          periodEnd: r.periodEnd?.toISOString?.() ?? null,
          issuedAt: r.issuedAt?.toISOString?.() ?? null,
          pdfUrl: `/api/billing/${tenantId}/invoices/${r.id}.pdf`,
        })),
      };
    },
  );

  // ── GET invoice PDF (streamed; signed-URL distribution upstream) ─────────────
  app.get(
    "/api/billing/:tenantId/invoices/:id.pdf",
    { schema: getInvoicePdfSchema },
    async (request, reply) => {
      const user = await requireAuth(request, reply);
      if (!user) return;
      const { tenantId, id } = request.params as { tenantId: string; id: string };
      if (!ensureOwnTenant(user, tenantId, reply)) return;
      // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
      if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "invoice_pdf" }))) return;

      const [row] = await db
        .select()
        .from(invoicesCache)
        .where(and(eq(invoicesCache.id, id), eq(invoicesCache.tenantId, tenantId)))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Invoice not found" });

      // Preferred path: a cached PDF in object storage, served via a
      // short-lived signed URL (ADR 0033). Object storage + signing live
      // behind infra config; when unset we fall back to streaming the PDF
      // straight from Stripe so the endpoint still works in every env.
      if (row.pdfObjectKey && process.env.INVOICE_PDF_SIGNED_URL_BASE) {
        const signed = `${process.env.INVOICE_PDF_SIGNED_URL_BASE}/${encodeURIComponent(
          row.pdfObjectKey,
        )}`;
        return reply.redirect(signed, 302);
      }
      try {
        const pdf = await downloadInvoicePdf(row.stripeInvoiceId);
        return reply
          .header("content-type", "application/pdf")
          .header("content-disposition", `inline; filename="${row.number ?? id}.pdf"`)
          .send(pdf);
      } catch (err) {
        if (err instanceof StripeNotConfiguredError) {
          return reply.code(503).send({ error: err.message });
        }
        log.warn("invoice pdf fetch failed", { id, tenantId });
        return reply.code(404).send({ error: "Invoice PDF unavailable" });
      }
    },
  );

  // ── GET usage series ────────────────────────────────────────────────────────
  app.get("/api/billing/:tenantId/usage", { schema: usageSeriesSchema }, async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    const { tenantId } = request.params as { tenantId: string };
    if (!ensureOwnTenant(user, tenantId, reply)) return;
    // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
    if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "seat_usage" }))) return;
    const granularity =
      (request.query as { granularity?: string }).granularity === "month" ? "month" : "day";

    const pool = await loadPool(db, tenantId);
    const overage = computeOverage({
      tenantId,
      allocated: pool.allocated,
      used: pool.used,
      hardCap: pool.hardCap ?? null,
    });
    // The authoritative per-period series lives in analytics-svc; here we
    // surface the latest aggregated point from the nightly utilization job
    // so the chart renders without that dependency.
    return {
      tenantId,
      granularity,
      overage,
      series: [
        {
          period: new Date().toISOString().slice(0, granularity === "month" ? 7 : 10),
          allocated: pool.allocated,
          used: pool.used,
        },
      ],
    };
  });

  // ── POST plan change (platform admin only + step-up MFA) ─────────────────────
  app.post(
    "/api/billing/:tenantId/plan/change",
    { schema: changePlanSchema },
    async (request, reply) => {
      const user = await requireAuth(request, reply);
      if (!user) return;
      const { tenantId } = request.params as { tenantId: string };
      if (!isPlatform(user)) {
        return reply.code(403).send({ error: "Only platform admins may change plans" });
      }
      if (!(await requirePlanChangeStepUp(user, request, reply))) return;

      const { planId } = request.body as { planId: string };
      // O20 (owner accepted the recommended default on 2026-11-15): only a
      // value subscriptions.plan may hold is written; anything else would be
      // read back by normalizeStoredPlan as premium-equivalent.
      if (typeof planId !== "string" || !isStoredPlanId(planId)) {
        return reply.code(400).send({ error: "invalid_plan_id", code: "invalid_plan_id" });
      }
      const sub = await loadSubscription(db, tenantId);
      // No subscription row: there is nothing to change, and the seat pool
      // must not be moved onto a plan no subscription records.
      if (!sub) return reply.code(404).send({ error: "subscription_not_found", code: "subscription_not_found" });
      const previousPlan = sub.plan ?? "none";

      // O20: an Apple or Google store row is billed by the store, whose
      // notifications own its plan; a local re-plan would diverge from what
      // the customer pays for and be overwritten by the next notification.
      if (sub.provider === "apple" || sub.provider === "google") {
        return reply
          .code(409)
          .send({ error: "store_billed_subscription", code: "store_billed_subscription" });
      }

      // The local plan must never diverge from the provider. A tenant with
      // a live Stripe subscription changes plan only when Stripe confirms the
      // price swap; this route resolves a provider price for the legacy
      // `family` plan only (STRIPE_PRICE_FAMILY), so every other target —
      // enterprise included — is refused with 409 provider_price_required
      // while a Stripe subscription is attached. A tenant without a Stripe
      // subscription (a contract-billed enterprise tenant) has no provider
      // record to diverge from, so its change stays local.
      const newPriceId = planId === "family" ? process.env.STRIPE_PRICE_FAMILY : null;
      if (sub.stripeSubscriptionId && !newPriceId) {
        return reply
          .code(409)
          .send({ error: "provider_price_required", code: "provider_price_required" });
      }
      if (sub.stripeSubscriptionId && newPriceId) {
        try {
          await changeSubscriptionPlan({
            stripeSubscriptionId: sub.stripeSubscriptionId,
            newPriceId,
          });
        } catch (err) {
          // Fail closed: nothing local is written. An unconfigured client
          // never reached Stripe; any other failure may have (a timeout after
          // the update landed), so it is flagged for reconciliation. A retry
          // reuses the same Stripe idempotency key.
          const unconfigured = err instanceof StripeNotConfiguredError;
          log.warn("stripe plan change unconfirmed", { tenantId });
          const code = unconfigured ? "provider_unconfigured" : "provider_update_unconfirmed";
          return reply.code(503).send({
            error: code,
            code,
            reconciliationRequired: !unconfigured,
          });
        }
      }
      await db
        .update(subscriptions)
        .set({ plan: planId, updatedAt: new Date() })
        .where(eq(subscriptions.id, sub.id));
      await db
        .update(seatPools)
        .set({ planId, updatedAt: new Date() })
        .where(eq(seatPools.tenantId, tenantId));

      await emitBillingAudit(db, log, {
        eventType: "billing.plan.changed",
        tenantId,
        userId: user.sub,
        resourceId: sub.stripeSubscriptionId ?? tenantId,
        details: { from: previousPlan, to: planId },
      });
      return { status: "changed", tenantId, plan: planId, previousPlan };
    },
  );

  // ── J1.1 / J1.2: Per-learner seat assignment (row-locked pool + plan assignment) ──
  app.post("/api/billing/:tenantId/seats/assign", async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    const { tenantId } = request.params as { tenantId: string };
    if (!ensureAllocator(user, tenantId, reply)) return;
    const body = (request.body ?? {}) as {
      learnerId?: string;
      learnerTenantId?: string | null;
      accountOwnerId?: string | null;
      schoolId?: string | null;
      planId?: "pro" | "premium" | "enterprise";
    };
    if (!body.learnerId) {
      return reply.code(400).send({ error: "learnerId is required", code: "invalid_learner_id" });
    }
    const res = await assignLearnerEnterpriseSeat(db, {
      sponsorTenantId: tenantId,
      learnerId: body.learnerId,
      learnerTenantId: body.learnerTenantId ?? null,
      accountOwnerId: body.accountOwnerId ?? null,
      schoolId: body.schoolId ?? null,
      assignedBy: user.sub,
      planId: body.planId,
    });
    if (!res.ok) {
      const status =
        res.code === "seat_pool_exhausted" || res.code === "contract_inactive"
          ? 409
          : res.code === "learner_not_found" || res.code === "seat_pool_not_found"
            ? 404
            : 400;
      return reply.code(status).send(res);
    }
    return reply.code(res.idempotent ? 200 : 201).send(res);
  });

  // ── J1.2: Internal S2S per-learner seat assignment (for identity-svc rostering) ──
  app.post("/api/billing/internal/seats/:tenantId/assign", async (request, reply) => {
    const service = resolveServiceIdentity(request.headers as Record<string, unknown>, {
      audience: "billing-svc",
    });
    if (service.kind !== "service") {
      return reply.code(401).send({ error: "service_identity_required", code: "service_identity_required" });
    }
    const { tenantId } = request.params as { tenantId: string };
    const body = (request.body ?? {}) as {
      learnerId?: string;
      learnerTenantId?: string | null;
      accountOwnerId?: string | null;
      schoolId?: string | null;
      assignedBy?: string | null;
      planId?: "pro" | "premium" | "enterprise";
    };
    if (!body.learnerId) {
      return reply.code(400).send({ error: "learnerId is required", code: "invalid_learner_id" });
    }
    const res = await assignLearnerEnterpriseSeat(db, {
      sponsorTenantId: tenantId,
      learnerId: body.learnerId,
      learnerTenantId: body.learnerTenantId ?? null,
      accountOwnerId: body.accountOwnerId ?? null,
      schoolId: body.schoolId ?? null,
      assignedBy: body.assignedBy ?? null,
      planId: body.planId,
    });
    if (!res.ok) {
      const status =
        res.code === "seat_pool_exhausted" || res.code === "contract_inactive"
          ? 409
          : res.code === "learner_not_found" || res.code === "seat_pool_not_found"
            ? 404
            : 400;
      return reply.code(status).send(res);
    }
    return reply.code(res.idempotent ? 200 : 201).send(res);
  });

  // ── J1.3: Revoke a learner's seat (floors learner to Free; family keeps data) ──
  app.post("/api/billing/:tenantId/seats/revoke", async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    const { tenantId } = request.params as { tenantId: string };
    if (!ensureAllocator(user, tenantId, reply)) return;
    const body = (request.body ?? {}) as { learnerId?: string; reason?: string };
    if (!body.learnerId) {
      return reply.code(400).send({ error: "learnerId is required", code: "invalid_learner_id" });
    }
    const res = await revokeLearnerEnterpriseSeat(db, {
      sponsorTenantId: tenantId,
      learnerId: body.learnerId,
      revokedBy: user.sub,
      reason: body.reason ?? null,
    });
    if (!res.ok) return reply.code(404).send(res);
    return res;
  });

  // ── J1.3: Atomically reassign a seat from one learner to another ───────────────
  app.post("/api/billing/:tenantId/seats/reassign", async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    const { tenantId } = request.params as { tenantId: string };
    if (!ensureAllocator(user, tenantId, reply)) return;
    const body = (request.body ?? {}) as {
      fromLearnerId?: string;
      toLearnerId?: string;
      toLearnerTenantId?: string | null;
      toAccountOwnerId?: string | null;
      schoolId?: string | null;
      planId?: "pro" | "premium" | "enterprise";
      reason?: string;
    };
    if (!body.fromLearnerId || !body.toLearnerId) {
      return reply
        .code(400)
        .send({ error: "fromLearnerId and toLearnerId are required", code: "invalid_reassign_input" });
    }
    const res = await reassignLearnerEnterpriseSeat(db, {
      sponsorTenantId: tenantId,
      fromLearnerId: body.fromLearnerId,
      toLearnerId: body.toLearnerId,
      toLearnerTenantId: body.toLearnerTenantId ?? null,
      toAccountOwnerId: body.toAccountOwnerId ?? null,
      schoolId: body.schoolId ?? null,
      actorId: user.sub,
      planId: body.planId,
      reason: body.reason ?? null,
    });
    if (!res.ok) {
      const status = res.code === "seat_pool_exhausted" || res.code === "contract_inactive" ? 409 : 404;
      return reply.code(status).send(res);
    }
    return res;
  });

  // ── J1.1: Approve / deny a pending seat-expansion request (platform admin) ────
  app.post("/api/billing/:tenantId/seat-requests/:requestId/approve", async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    if (!isPlatform(user)) {
      return reply.code(403).send({ error: "Only platform admins may approve seat requests" });
    }
    const { tenantId, requestId } = request.params as { tenantId: string; requestId: string };
    const body = (request.body ?? {}) as { resolutionNotes?: string };
    const res = await reviewSeatRequest(db, {
      tenantId,
      requestId,
      decision: "approve",
      actorId: user.sub,
      resolutionNotes: body.resolutionNotes ?? null,
    });
    if (!res.ok) {
      return reply.code(res.code === "request_not_found" ? 404 : 409).send(res);
    }
    return res;
  });

  app.post("/api/billing/:tenantId/seat-requests/:requestId/deny", async (request, reply) => {
    const user = await requireAuth(request, reply);
    if (!user) return;
    if (!isPlatform(user)) {
      return reply.code(403).send({ error: "Only platform admins may deny seat requests" });
    }
    const { tenantId, requestId } = request.params as { tenantId: string; requestId: string };
    const body = (request.body ?? {}) as { resolutionNotes?: string };
    const res = await reviewSeatRequest(db, {
      tenantId,
      requestId,
      decision: "deny",
      actorId: user.sub,
      resolutionNotes: body.resolutionNotes ?? null,
    });
    if (!res.ok) {
      return reply.code(res.code === "request_not_found" ? 404 : 409).send(res);
    }
    return res;
  });
}
