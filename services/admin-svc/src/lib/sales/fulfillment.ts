/**
 * RT-08 — idempotent, per-step order fulfillment, driven by the admin-svc
 * transactional outbox (`sales.fulfillment.step`).
 *
 * Steps and what each one reuses, by order kind (new | expansion | renewal):
 *
 *   contract              new: if the order names a new customer, identity-svc
 *                         POST /api/admin/internal/sales/tenants creates the
 *                         tenant first (the create-district helpers; keyed on
 *                         the order id) and the order records it. Then, in one
 *                         transaction, an enterprise_contracts row (seat model,
 *                         the order's seats and term) linked on the order.
 *                         expansion: seat_limit += the order's seats on the
 *                         base contract. renewal: ends_at = the new term end,
 *                         seat_limit = the order's seats, status back to
 *                         active (a suspended contract stays suspended).
 *                         The change and "step done" commit together, so an
 *                         expansion's seats are added exactly once.
 *   collaboration_limits  admin-svc, one transaction: applies the limits the
 *                         accepted quote carried to the contract (the same
 *                         columns and change metadata as the collaboration-
 *                         limits PUT, which stays for later changes).
 *   seat_pool             billing-svc POST /api/billing/internal/seat-pools/
 *                         :tenantId/provision, mode new | add | set by kind,
 *                         idempotent on the order id.
 *   entitlements          billing-svc POST /api/billing/internal/pilots/
 *                         provision — the existing tenant-entitlement write
 *                         (licensing tier, seat limit = the contract's seat
 *                         limit after the contract step, ACTIVE enterprise
 *                         subscription to the contract end), idempotent on
 *                         (tenant, coupon code); the code is the order's.
 *   deployment            admin-svc, in one transaction: the tenant's school
 *                         deployment (F7), linked to the contract; an existing
 *                         active one is reused.
 *
 * Dependencies: every other step waits for contract (it is the step that
 * may create the tenant); entitlements also waits for seat_pool. The
 * fulfillment request enqueues contract; a finished step enqueues its
 * dependents in the SAME transaction that records it done, so a crash can
 * lose no step.
 *
 * Idempotency: every outbox row carries (orderId, step, generation). The
 * worker locks the step row, and a row whose generation is not the step's
 * current one (superseded by a retry) or whose step is already done is a
 * no-op. Cross-service writes are idempotent on the order id on the billing
 * side, so a redelivery after a crash between the call and the outcome
 * write cannot provision twice.
 *
 * A transient failure (network, 429/5xx) keeps the step `pending` with its
 * error and lets the outbox back off, up to STEP_MAX_ATTEMPTS; then, or on a
 * permanent failure, the step is `failed` and the outbox row dead-letters.
 * `POST /orders/:id/fulfillment/retry` re-runs that one step under a new
 * generation and never touches completed steps.
 */
import { and, eq, sql } from "drizzle-orm";
import {
  ADMIN_OPERATION_AGGREGATE,
  enqueueAdaptiveEvent,
  enterpriseContracts,
  leadSubmissions,
  salesDeals,
  salesFulfillmentSteps,
  salesOrders,
  salesQuotes,
  users,
  writeAdminAudit,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
  type SalesFulfillmentStep,
} from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { billingBaseUrl } from "../school-deployments/billing.js";
import { createDeployment, findActiveDeployment } from "../school-deployments/store.js";
import { entitlementDays } from "./pricing.js";

export const SALES_FULFILLMENT_EVENT = "sales.fulfillment.step";
export const SALES_SOURCE_SERVICE = "admin-svc";
export const STEP_MAX_ATTEMPTS = 5;
const WORKER = "admin-svc fulfillment worker";
const NIL_UUID = "00000000-0000-0000-0000-000000000000";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const STEP_DEPENDENCIES: Record<SalesFulfillmentStep, SalesFulfillmentStep[]> = {
  contract: [],
  collaboration_limits: ["contract"],
  seat_pool: ["contract"],
  entitlements: ["contract", "seat_pool"],
  deployment: ["contract"],
};

/** Steps the fulfillment request enqueues (no dependencies). */
export const INITIAL_STEPS: SalesFulfillmentStep[] = ["contract"];

const STEP_AUDIENCE: Record<SalesFulfillmentStep, string> = {
  contract: "admin-svc",
  collaboration_limits: "admin-svc",
  seat_pool: "billing-svc",
  entitlements: "billing-svc",
  deployment: "admin-svc",
};

export interface StepPayload {
  orderId: string;
  step: SalesFulfillmentStep;
  generation: number;
  /** The operation whose receipt this delivery belongs to (request or retry). */
  operationId: string;
}

/** The delivery a request/retry operation enqueues through runAdminOperation. */
export function stepDelivery(p: StepPayload) {
  return {
    eventType: SALES_FULFILLMENT_EVENT,
    audience: STEP_AUDIENCE[p.step],
    payload: { ...p },
    maxAttempts: STEP_MAX_ATTEMPTS,
    idempotencySuffix: `${p.step}:${p.generation}`,
  };
}

/** Idempotency key of a dependent step enqueued by the worker. */
export const chainedStepKey = (orderId: string, step: string, generation: number) =>
  `sales.fulfillment:${orderId}:${step}:${generation}`;

// ── billing transport ──────────────────────────────────────────────────

export type BillingCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null; error: string; code: string | null; retryable: boolean };

export interface SeatPoolRequest {
  tenantId: string;
  orderId: string;
  orderReference: string;
  seats: number;
  perSeatCents: number;
  /** new: create/claim the pool; add: += seats (expansion); set: = seats (renewal). */
  mode: "new" | "add" | "set";
  actorUserId: string | null;
  correlationId?: string;
}

export interface EntitlementRequest {
  tenantId: string;
  orderId: string;
  seats: number;
  durationDays: number;
  couponCode: string;
  actorUserId: string;
  correlationId?: string;
}

export interface SalesBillingTransport {
  provisionSeatPool(req: SeatPoolRequest): Promise<BillingCallResult<{ provisioned: boolean; total: number }>>;
  provisionEntitlement(
    req: EntitlementRequest,
  ): Promise<BillingCallResult<{ provisioned: boolean; couponCode: string; expiresAt: string | null; seatLimit: number | null }>>;
}

/** Deterministic, idempotent coupon code for the order's entitlement write. */
export const orderCouponCode = (orderId: string) => `SO-${orderId.replace(/-/g, "").toUpperCase()}`;

function codeFromExcerpt(excerpt: string | undefined): string | null {
  if (!excerpt) return null;
  try {
    const j = JSON.parse(excerpt);
    if (typeof j?.code === "string") return j.code;
    if (typeof j?.error === "string") return j.error;
  } catch {
    /* not JSON */
  }
  return null;
}

export function defaultSalesBillingTransport(
  opts: { baseUrl?: string; fetchImpl?: typeof fetch } = {},
): SalesBillingTransport {
  const base = () => opts.baseUrl ?? billingBaseUrl();
  const wrap = <T>(r: Awaited<ReturnType<typeof callInternalService<T>>>): BillingCallResult<T> =>
    r.ok
      ? { ok: true, data: r.data }
      : {
          ok: false,
          status: r.status,
          error: r.error,
          code: codeFromExcerpt((r as { bodyExcerpt?: string }).bodyExcerpt),
          retryable: r.retryable,
        };
  return {
    async provisionSeatPool(req) {
      return wrap(
        await callInternalService<{ provisioned: boolean; total: number }>({
          serviceName: "admin-svc",
          audience: "billing-svc",
          tenantId: req.tenantId,
          correlationId: req.correlationId,
          idempotencyKey: `sales-order:${req.orderId}:seat_pool`,
          method: "POST",
          url: new URL(`/api/billing/internal/seat-pools/${encodeURIComponent(req.tenantId)}/provision`, base()).toString(),
          body: {
            orderId: req.orderId,
            orderReference: req.orderReference,
            seats: req.seats,
            perSeatCents: req.perSeatCents,
            planId: "enterprise",
            mode: req.mode,
            actorUserId: req.actorUserId,
          },
          timeoutMs: 10_000,
          retries: 0,
          parse: (json) => {
            const j = (json ?? {}) as Record<string, any>;
            if (j.ok !== true || typeof j.pool?.total !== "number") throw new Error("seat pool response malformed");
            return { provisioned: j.provisioned === true, total: j.pool.total };
          },
          fetchImpl: opts.fetchImpl,
        }),
      );
    },
    async provisionEntitlement(req) {
      return wrap(
        await callInternalService({
          serviceName: "admin-svc",
          audience: "billing-svc",
          tenantId: req.tenantId,
          correlationId: req.correlationId,
          idempotencyKey: `sales-order:${req.orderId}:entitlements`,
          method: "POST",
          url: new URL("/api/billing/internal/pilots/provision", base()).toString(),
          body: {
            tenantId: req.tenantId,
            plan: "enterprise",
            tier: "enterprise",
            seatLimit: req.seats,
            durationDays: req.durationDays,
            couponCode: req.couponCode,
            actorUserId: req.actorUserId,
          },
          timeoutMs: 10_000,
          retries: 0,
          parse: (json) => {
            const j = (json ?? {}) as Record<string, any>;
            if (j.ok !== true) throw new Error("provision response not ok");
            return {
              provisioned: j.provisioned === true,
              couponCode: typeof j.couponCode === "string" ? j.couponCode : req.couponCode,
              expiresAt: j.expiresAt ? new Date(j.expiresAt).toISOString() : null,
              seatLimit: j.seatLimit == null ? null : Number(j.seatLimit),
            };
          },
          fetchImpl: opts.fetchImpl,
        }),
      );
    },
  };
}

// ── identity transport (new-customer tenant) ───────────────────────────

export interface TenantRequest {
  orderId: string;
  orderReference: string;
  name: string;
  type: string;
  firstAdmin: { name: string; email: string };
  requestedBy: { sub: string; email: string | null; role: string | null };
  correlationId?: string;
}

export interface SalesIdentityTransport {
  createTenant(
    req: TenantRequest,
  ): Promise<BillingCallResult<{ created: boolean; tenantId: string; inviteId: string | null; inviteDelivery: string | null }>>;
}

function identityBaseUrl(): string {
  const v = process.env.IDENTITY_SVC_URL;
  if (v) return v;
  if (process.env.NODE_ENV === "production") throw new Error("admin-svc: IDENTITY_SVC_URL must be set in production");
  return "http://localhost:3001";
}

export function defaultSalesIdentityTransport(
  opts: { baseUrl?: string; fetchImpl?: typeof fetch } = {},
): SalesIdentityTransport {
  return {
    async createTenant(req) {
      const r = await callInternalService<{
        created: boolean;
        tenantId: string;
        inviteId: string | null;
        inviteDelivery: string | null;
      }>({
        serviceName: "admin-svc",
        audience: "identity-svc",
        correlationId: req.correlationId,
        idempotencyKey: `sales-order:${req.orderId}:tenant`,
        method: "POST",
        url: new URL("/api/admin/internal/sales/tenants", opts.baseUrl ?? identityBaseUrl()).toString(),
        body: {
          orderId: req.orderId,
          orderReference: req.orderReference,
          name: req.name,
          type: req.type,
          firstAdmin: req.firstAdmin,
          requestedBy: req.requestedBy,
        },
        timeoutMs: 10_000,
        retries: 0,
        parse: (json) => {
          const j = (json ?? {}) as Record<string, any>;
          if (j.ok !== true || typeof j.tenant?.id !== "string") throw new Error("tenant response malformed");
          return {
            created: j.created === true,
            tenantId: j.tenant.id,
            inviteId: typeof j.invite?.id === "string" ? j.invite.id : null,
            inviteDelivery: typeof j.invite?.delivery === "string" ? j.invite.delivery : null,
          };
        },
        fetchImpl: opts.fetchImpl,
      });
      return r.ok
        ? { ok: true, data: r.data }
        : {
            ok: false,
            status: r.status,
            error: r.error,
            code: codeFromExcerpt((r as { bodyExcerpt?: string }).bodyExcerpt),
            retryable: r.retryable,
          };
    },
  };
}

export interface SalesFulfillmentDeps {
  billing?: SalesBillingTransport;
  identity?: SalesIdentityTransport;
  now?: () => Date;
}

// ── order status ───────────────────────────────────────────────────────

/** Order status from its steps: all done → active; any failed → partially_failed; else provisioning. */
export function statusFromSteps(steps: Array<{ state: string }>): "active" | "partially_failed" | "provisioning" {
  if (steps.length > 0 && steps.every((s) => s.state === "done")) return "active";
  if (steps.some((s) => s.state === "failed")) return "partially_failed";
  return "provisioning";
}

/** Recompute and persist the order status inside `tx` (only while fulfillment owns it). */
export async function refreshOrderStatus(tx: any, orderId: string, now: Date): Promise<string> {
  // Serialize on the order row BEFORE reading the steps: two steps that
  // finish at the same moment would otherwise each see the other still
  // pending and leave the order in `provisioning` with every step done.
  // Lock order everywhere: step row first, then order row.
  await tx.select({ id: salesOrders.id }).from(salesOrders).where(eq(salesOrders.id, orderId)).for("update");
  const steps = await tx
    .select({ state: salesFulfillmentSteps.state })
    .from(salesFulfillmentSteps)
    .where(eq(salesFulfillmentSteps.orderId, orderId));
  const next = statusFromSteps(steps);
  const [updated] = await tx
    .update(salesOrders)
    .set({
      status: next,
      activatedAt:
        next === "active"
          ? sql`coalesce(${salesOrders.activatedAt}, ${now.toISOString()}::timestamptz)`
          : sql`${salesOrders.activatedAt}`,
      updatedAt: now,
    })
    .where(
      and(
        eq(salesOrders.id, orderId),
        sql`${salesOrders.status} IN ('provisioning', 'partially_failed', 'active')`,
      ),
    )
    .returning({ status: salesOrders.status });
  return updated?.status ?? next;
}

// ── the worker ─────────────────────────────────────────────────────────

class StepFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** Safe to re-run automatically (transient). */
    readonly transient: boolean,
    /** An operator may retry it (the client's Retry button). */
    readonly operatorRetryable = true,
  ) {
    super(message);
  }
}

interface StepContext {
  order: typeof salesOrders.$inferSelect;
  deal: typeof salesDeals.$inferSelect;
  payload: StepPayload;
  now: Date;
}

const actorOf = (order: { fulfillmentRequestedBy: string | null }) =>
  order.fulfillmentRequestedBy && UUID_RE.test(order.fulfillmentRequestedBy) ? order.fulfillmentRequestedBy : NIL_UUID;

async function auditStep(
  tx: any,
  ctx: StepContext,
  action: "sales.fulfillment.step_done" | "sales.fulfillment.step_failed",
  details: Record<string, unknown>,
) {
  await writeAdminAudit(tx, {
    action,
    actorId: actorOf(ctx.order),
    actorEmail: "",
    actorRole: "service",
    resourceType: "sales_order",
    resourceId: ctx.order.id,
    tenantId: ctx.order.customerTenantId ?? null,
    details: {
      dealId: ctx.order.dealId,
      orderId: ctx.order.id,
      orderReference: ctx.order.reference,
      step: ctx.payload.step,
      generation: ctx.payload.generation,
      operationId: ctx.payload.operationId,
      executedBy: WORKER,
      ...details,
    },
  });
}

/** Lock the step row; null unless this delivery is the step's current, still-pending run. */
async function lockCurrentStep(tx: any, p: StepPayload) {
  const [row] = await tx
    .select()
    .from(salesFulfillmentSteps)
    .where(and(eq(salesFulfillmentSteps.orderId, p.orderId), eq(salesFulfillmentSteps.step, p.step)))
    .for("update")
    .limit(1);
  if (!row || row.generation !== p.generation || row.state !== "pending") return null;
  return row;
}

async function enqueueDependents(tx: any, ctx: StepContext, finished: SalesFulfillmentStep) {
  const dependents = (Object.keys(STEP_DEPENDENCIES) as SalesFulfillmentStep[]).filter((s) =>
    STEP_DEPENDENCIES[s].includes(finished),
  );
  for (const step of dependents) {
    const [row] = await tx
      .select()
      .from(salesFulfillmentSteps)
      .where(and(eq(salesFulfillmentSteps.orderId, ctx.order.id), eq(salesFulfillmentSteps.step, step)))
      .limit(1);
    if (!row || row.state !== "pending") continue;
    const deps = await tx
      .select({ step: salesFulfillmentSteps.step, state: salesFulfillmentSteps.state })
      .from(salesFulfillmentSteps)
      .where(eq(salesFulfillmentSteps.orderId, ctx.order.id));
    const done = new Set(deps.filter((d: any) => d.state === "done").map((d: any) => d.step));
    done.add(finished);
    if (!STEP_DEPENDENCIES[step].every((d) => done.has(d))) continue;
    const payload: StepPayload = {
      orderId: ctx.order.id,
      step,
      generation: row.generation,
      operationId: ctx.payload.operationId,
    };
    await enqueueAdaptiveEvent(tx, {
      tenantId: ctx.order.customerTenantId,
      eventType: SALES_FULFILLMENT_EVENT,
      aggregateType: ADMIN_OPERATION_AGGREGATE,
      aggregateId: ctx.payload.operationId,
      payload: { ...payload },
      sourceService: SALES_SOURCE_SERVICE,
      audience: STEP_AUDIENCE[step],
      correlationId: ctx.payload.operationId,
      idempotencyKey: chainedStepKey(ctx.order.id, step, row.generation),
      maxAttempts: STEP_MAX_ATTEMPTS,
    });
  }
}

/** Record a finished step, enqueue its dependents and refresh the order — one transaction. */
async function recordDone(tx: any, ctx: StepContext, outcome: Record<string, unknown>) {
  await tx
    .update(salesFulfillmentSteps)
    .set({
      state: "done",
      attempts: sql`${salesFulfillmentSteps.attempts} + 1`,
      errorCode: null,
      lastError: null,
      retryable: false,
      outcome,
      completedAt: ctx.now,
      updatedAt: ctx.now,
    })
    .where(and(eq(salesFulfillmentSteps.orderId, ctx.order.id), eq(salesFulfillmentSteps.step, ctx.payload.step)));
  await auditStep(tx, ctx, "sales.fulfillment.step_done", { outcome });
  await enqueueDependents(tx, ctx, ctx.payload.step);
  await refreshOrderStatus(tx, ctx.order.id, ctx.now);
}

async function recordFailure(
  db: any,
  ctx: StepContext,
  failure: StepFailure,
  priorAttempts: number,
): Promise<OutboxDeliveryResult> {
  const attempts = priorAttempts + 1;
  const final = !failure.transient || attempts >= STEP_MAX_ATTEMPTS;
  await db.transaction(async (tx: any) => {
    const row = await lockCurrentStep(tx, ctx.payload);
    if (!row) return;
    await tx
      .update(salesFulfillmentSteps)
      .set({
        // A transient failure the outbox will re-run stays pending (with
        // its error); only a final one reads as failed.
        state: final ? "failed" : "pending",
        attempts,
        errorCode: failure.code,
        lastError: failure.message.slice(0, 2000),
        retryable: final ? failure.operatorRetryable : false,
        updatedAt: ctx.now,
      })
      .where(eq(salesFulfillmentSteps.id, row.id));
    if (final) {
      await auditStep(tx, ctx, "sales.fulfillment.step_failed", {
        errorCode: failure.code,
        error: failure.message.slice(0, 500),
        attempts,
      });
    }
    await refreshOrderStatus(tx, ctx.order.id, ctx.now);
  });
  return { ok: false, error: `${failure.code}: ${failure.message}`.slice(0, 2000), retryable: !final };
}

function billingFailure(step: string, r: Extract<BillingCallResult<unknown>, { ok: false }>): StepFailure {
  const code = r.code ?? (r.status ? `billing_http_${r.status}` : "billing_unreachable");
  const message =
    r.status == null
      ? `billing-svc did not answer the ${step} request (${r.error}).`
      : `billing-svc refused the ${step} request (${r.status}${r.code ? ` ${r.code}` : ""}).`;
  // 400 means this service sent something billing considers malformed: a
  // bug, not something an operator retry can fix.
  return new StepFailure(code, message, r.retryable, r.status !== 400);
}

async function runInProcessStep(
  db: any,
  ctx: StepContext,
  body: (tx: any) => Promise<Record<string, unknown>>,
): Promise<OutboxDeliveryResult | null> {
  let failure: StepFailure | null = null;
  let prior = 0;
  await db.transaction(async (tx: any) => {
    const row = await lockCurrentStep(tx, ctx.payload);
    if (!row) return;
    prior = row.attempts;
    try {
      const outcome = await tx.transaction(async (sp: any) => body(sp));
      await recordDone(tx, ctx, outcome);
    } catch (err) {
      if (err instanceof StepFailure) failure = err;
      else throw err;
    }
  });
  if (failure) return recordFailure(db, ctx, failure, prior);
  return null;
}

async function runBillingStep(
  db: any,
  ctx: StepContext,
  call: () => Promise<BillingCallResult<Record<string, unknown>>>,
): Promise<OutboxDeliveryResult | null> {
  // Cheap pre-check so a stale or finished delivery never calls billing.
  const [row] = await db
    .select()
    .from(salesFulfillmentSteps)
    .where(and(eq(salesFulfillmentSteps.orderId, ctx.order.id), eq(salesFulfillmentSteps.step, ctx.payload.step)))
    .limit(1);
  if (!row || row.generation !== ctx.payload.generation || row.state !== "pending") return null;
  const result = await call();
  if (!result.ok) return recordFailure(db, ctx, billingFailure(ctx.payload.step, result), row.attempts);
  await db.transaction(async (tx: any) => {
    const locked = await lockCurrentStep(tx, ctx.payload);
    if (!locked) return;
    await recordDone(tx, ctx, result.data);
  });
  return null;
}

export async function deliverSalesFulfillmentStep(
  db: any,
  row: OutboxDeliveryRow,
  deps: SalesFulfillmentDeps = {},
): Promise<OutboxDeliveryResult> {
  const p = row.payload as unknown as StepPayload;
  if (!p || typeof p.orderId !== "string" || !UUID_RE.test(p.orderId) || typeof p.step !== "string") {
    return { ok: false, error: "malformed sales.fulfillment.step payload", retryable: false };
  }
  const now = (deps.now ?? (() => new Date()))();
  const [order] = await db.select().from(salesOrders).where(eq(salesOrders.id, p.orderId)).limit(1);
  if (!order) return { ok: false, error: `order ${p.orderId} not found`, retryable: false };
  // Belt and braces: the CHECK constraint and the step-insert trigger
  // already make an unauthorized order with steps impossible.
  if (!order.authorizedAt) {
    return { ok: false, error: `order ${order.reference} is not commercially authorized`, retryable: false };
  }
  // Only the contract step may run before the customer tenant exists (it is
  // the step that creates it); every other step depends on it.
  if (!order.customerTenantId && p.step !== "contract") {
    return { ok: false, error: `order ${order.reference} has no customer tenant yet`, retryable: true };
  }
  if (!["provisioning", "partially_failed", "active"].includes(order.status)) return { ok: true };
  const [current] = await db
    .select({ state: salesFulfillmentSteps.state, generation: salesFulfillmentSteps.generation })
    .from(salesFulfillmentSteps)
    .where(and(eq(salesFulfillmentSteps.orderId, p.orderId), eq(salesFulfillmentSteps.step, p.step)))
    .limit(1);
  // A finished step, or a delivery a retry has superseded, is a no-op.
  if (!current || current.generation !== p.generation || current.state === "done") return { ok: true };
  // A FAILED step runs again only through POST /orders/:id/fulfillment/retry
  // (new generation, sales.fulfillment.retry capability) — never because a
  // dead-lettered row was replayed from somewhere else.
  if (current.state === "failed") {
    return {
      ok: false,
      error: `the ${p.step} step failed; retry it through POST /orders/${p.orderId}/fulfillment/retry`,
      retryable: false,
    };
  }
  const [deal] = await db.select().from(salesDeals).where(eq(salesDeals.id, order.dealId)).limit(1);
  const ctx: StepContext = { order, deal, payload: p, now };
  const transports = {
    billing: deps.billing ?? defaultSalesBillingTransport(),
    identity: deps.identity ?? defaultSalesIdentityTransport(),
  };
  try {
    return (await runStep(db, ctx, transports)) ?? { ok: true };
  } catch (err) {
    // An unexpected error (database, bug) is transient from the outbox's
    // point of view; record it on the step so it never reads as silent.
    return recordFailure(
      db,
      ctx,
      new StepFailure("internal_error", err instanceof Error ? err.message : String(err), true),
      Math.max(0, row.attempts),
    );
  }
}

const termStartAt = (d: unknown) => new Date(`${String(d).slice(0, 10)}T00:00:00.000Z`);
const termEndAt = (d: unknown) => new Date(`${String(d).slice(0, 10)}T23:59:59.999Z`);

/** The new customer's tenant, created through identity-svc before the contract. */
async function ensureCustomerTenant(
  db: any,
  ctx: StepContext,
  identity: SalesIdentityTransport,
): Promise<{ tenantId: string; created: boolean; inviteId: string | null; inviteDelivery: string | null } | StepFailure> {
  const { order } = ctx;
  if (order.customerTenantId) return { tenantId: order.customerTenantId, created: false, inviteId: null, inviteDelivery: null };
  const spec = (order.newTenant ?? null) as { name?: string; type?: string; firstAdmin?: { name: string; email: string } } | null;
  if (!spec?.name || !spec.firstAdmin) {
    return new StepFailure("customer_tenant_missing", "The order names neither a customer tenant nor a tenant to create.", false, false);
  }
  const [requester] = await db
    .select({ id: users.id, email: users.email, role: users.role })
    .from(users)
    .where(eq(users.id, actorOf(order)))
    .limit(1);
  const r = await identity.createTenant({
    orderId: order.id,
    orderReference: order.reference,
    name: spec.name,
    type: spec.type ?? "B2B_DISTRICT",
    firstAdmin: spec.firstAdmin,
    requestedBy: { sub: actorOf(order), email: requester?.email ?? null, role: requester?.role ?? null },
    correlationId: ctx.payload.operationId,
  });
  if (!r.ok) {
    const code = r.code ?? (r.status ? `identity_http_${r.status}` : "identity_unreachable");
    return new StepFailure(
      code,
      r.status == null
        ? `identity-svc did not answer the tenant request (${r.error}).`
        : `identity-svc refused the tenant request (${r.status}${r.code ? ` ${r.code}` : ""}).`,
      r.retryable,
      r.status !== 400,
    );
  }
  return r.data;
}

/** The order's collaboration limits as enterprise-contract columns. */
function contractLimitColumns(limits: Record<string, unknown>) {
  const n = (v: unknown) => (typeof v === "number" ? v : null);
  return {
    parentsPerLearner: n(limits.parentsPerLearner),
    caregiversPerLearner: n(limits.caregiversPerLearner),
    parentInvitedTherapistsPerLearner: n(limits.parentInvitedTherapistsPerLearner),
    parentInvitedTeachersPerLearner: n(limits.parentInvitedTeachersPerLearner),
    districtAssignedTeachers: n(limits.districtAssignedTeachers),
    districtAssignedTherapists: n(limits.districtAssignedTherapists),
  };
}

async function runStep(
  db: any,
  ctx: StepContext,
  transports: { billing: SalesBillingTransport; identity: SalesIdentityTransport },
): Promise<OutboxDeliveryResult | null> {
  const { order, deal, payload: p, now } = ctx;
  const { billing, identity } = transports;
  let result: OutboxDeliveryResult | null;
  switch (p.step) {
    case "contract": {
      // A new customer's tenant is created first (cross-service, keyed on
      // the order id, so a retry finds the same tenant).
      let tenant: Awaited<ReturnType<typeof ensureCustomerTenant>> | null = null;
      if (order.kind === "new" && !order.customerTenantId) {
        const [row] = await db
          .select({ state: salesFulfillmentSteps.state, attempts: salesFulfillmentSteps.attempts })
          .from(salesFulfillmentSteps)
          .where(and(eq(salesFulfillmentSteps.orderId, order.id), eq(salesFulfillmentSteps.step, "contract")))
          .limit(1);
        tenant = await ensureCustomerTenant(db, ctx, identity);
        if (tenant instanceof StepFailure) return recordFailure(db, ctx, tenant, row?.attempts ?? 0);
      }
      result = await runInProcessStep(db, ctx, async (tx) => {
        const [fresh] = await tx.select().from(salesOrders).where(eq(salesOrders.id, order.id)).limit(1);
        let tenantId = fresh.customerTenantId as string | null;
        if (!tenantId && tenant && !(tenant instanceof StepFailure)) {
          tenantId = tenant.tenantId;
          await tx
            .update(salesOrders)
            .set({ customerTenantId: tenantId, customerTenantCreated: true, updatedAt: now })
            .where(eq(salesOrders.id, order.id));
        }
        const tenantOutcome =
          tenant && !(tenant instanceof StepFailure)
            ? { tenantId, tenantCreated: true, inviteId: tenant.inviteId, inviteDelivery: tenant.inviteDelivery }
            : {};
        const [quote] = await tx.select().from(salesQuotes).where(eq(salesQuotes.id, order.quoteId)).limit(1);
        const version = `${order.reference}/r${quote?.revision ?? 0}`.slice(0, 40);

        if (order.kind === "new") {
          if (fresh.enterpriseContractId) return { contractId: fresh.enterpriseContractId, created: false, ...tenantOutcome };
          const [contract] = await tx
            .insert(enterpriseContracts)
            .values({
              tenantId,
              organizationName: deal.contractingOrganization,
              contractRef: order.reference,
              pricingModel: "seat",
              seatLimit: order.seats,
              status: "active",
              contractVersion: version,
              startsAt: termStartAt(order.termStart),
              endsAt: termEndAt(order.termEnd),
              isPilot: false,
              collaborationLimitsProvisioned: false,
            } as any)
            .returning({ id: enterpriseContracts.id });
          await tx
            .update(salesOrders)
            .set({ enterpriseContractId: contract.id, updatedAt: now })
            .where(eq(salesOrders.id, order.id));
          return { contractId: contract.id, created: true, seatLimit: order.seats, ...tenantOutcome };
        }

        // Expansion / renewal: change the base contract. This UPDATE and the
        // step's "done" commit in the same transaction, under the step lock,
        // so a retry or redelivery can never apply the delta twice.
        const [contract] = await tx
          .select()
          .from(enterpriseContracts)
          .where(eq(enterpriseContracts.id, fresh.enterpriseContractId))
          .for("update")
          .limit(1);
        if (!contract) throw new StepFailure("contract_not_found", "The base order's contract no longer exists.", false, false);
        if (order.kind === "expansion") {
          const before = contract.seatLimit ?? 0;
          const after = before + order.seats;
          await tx
            .update(enterpriseContracts)
            .set({ seatLimit: after, contractVersion: version, updatedAt: now } as any)
            .where(eq(enterpriseContracts.id, contract.id));
          return { contractId: contract.id, seatLimitBefore: before, seatLimit: after };
        }
        const endsBefore = contract.endsAt ? new Date(contract.endsAt).toISOString() : null;
        await tx
          .update(enterpriseContracts)
          .set({
            seatLimit: order.seats,
            endsAt: termEndAt(order.termEnd),
            graceEndsAt: null,
            // A suspended contract stays suspended: renewal is not a resume.
            status: contract.status === "suspended" ? "suspended" : "active",
            contractVersion: version,
            updatedAt: now,
          } as any)
          .where(eq(enterpriseContracts.id, contract.id));
        return {
          contractId: contract.id,
          seatLimitBefore: contract.seatLimit ?? null,
          seatLimit: order.seats,
          endsAtBefore: endsBefore,
          endsAt: termEndAt(order.termEnd).toISOString(),
        };
      });
      break;
    }

    case "collaboration_limits":
      // Applies the limits the issued (step-up-gated) quote froze; the
      // collaboration-limits PUT stays for later changes.
      result = await runInProcessStep(db, ctx, async (tx) => {
        const [fresh] = await tx
          .select({ contractId: salesOrders.enterpriseContractId })
          .from(salesOrders)
          .where(eq(salesOrders.id, order.id))
          .limit(1);
        if (!fresh?.contractId) {
          throw new StepFailure("contract_not_ready", "The contract step has not created the contract yet.", false);
        }
        const limits = (order.collaborationLimits ?? {}) as Record<string, unknown>;
        const columns = contractLimitColumns(limits);
        await tx
          .update(enterpriseContracts)
          .set({
            collaborationLimitsProvisioned: true,
            ...columns,
            collaborationLimitsReason: `Order ${order.reference} fulfillment (accepted quote)`,
            collaborationLimitsReference: order.reference,
            collaborationLimitsEffectiveAt: now,
            collaborationLimitsUpdatedBy: actorOf(order),
            collaborationLimitsUpdatedAt: now,
            collaborationLimitsOperationId: p.operationId,
            updatedAt: now,
          } as any)
          .where(eq(enterpriseContracts.id, fresh.contractId));
        return { contractId: fresh.contractId, limits: columns, source: limits.source ?? null };
      });
      break;

    case "seat_pool":
      result = await runBillingStep(db, ctx, async () => {
        const r = await billing.provisionSeatPool({
          tenantId: order.customerTenantId!,
          orderId: order.id,
          orderReference: order.reference,
          seats: order.seats,
          perSeatCents: order.unitMinor,
          mode: order.kind === "expansion" ? "add" : order.kind === "renewal" ? "set" : "new",
          actorUserId: order.fulfillmentRequestedBy,
          correlationId: p.operationId,
        });
        return r.ok
          ? { ok: true, data: { poolTotal: r.data.total, provisioned: r.data.provisioned, mode: order.kind } }
          : r;
      });
      break;

    case "entitlements": {
      // The tenant's seat limit and subscription follow the CONTRACT as the
      // contract step left it (an expansion's new total; a renewal's new
      // end), so a retry always writes the same absolute values.
      const [contract] = order.enterpriseContractId
        ? await db
            .select({ seatLimit: enterpriseContracts.seatLimit, endsAt: enterpriseContracts.endsAt })
            .from(enterpriseContracts)
            .where(eq(enterpriseContracts.id, order.enterpriseContractId))
            .limit(1)
        : [];
      const seatLimit = contract?.seatLimit ?? order.seats;
      const endDay = contract?.endsAt ? new Date(contract.endsAt).toISOString().slice(0, 10) : String(order.termEnd).slice(0, 10);
      const days = entitlementDays(endDay, now);
      if (days === null) {
        result = await recordFailure(
          db,
          ctx,
          new StepFailure("term_already_ended", "The order's term has already ended; nothing to entitle.", false, false),
          0,
        );
        break;
      }
      result = await runBillingStep(db, ctx, async () => {
        const r = await billing.provisionEntitlement({
          tenantId: order.customerTenantId!,
          orderId: order.id,
          seats: seatLimit,
          durationDays: days,
          couponCode: orderCouponCode(order.id),
          actorUserId: actorOf(order),
          correlationId: p.operationId,
        });
        return r.ok ? { ok: true, data: { ...r.data, durationDays: days } } : r;
      });
      break;
    }

    case "deployment":
      result = await runInProcessStep(db, ctx, async (tx) => {
        const [fresh] = await tx
          .select({ contractId: salesOrders.enterpriseContractId })
          .from(salesOrders)
          .where(eq(salesOrders.id, order.id))
          .limit(1);
        const existing = await findActiveDeployment(tx, order.customerTenantId!, null);
        if (existing) return { deploymentId: existing.id, reused: true };
        const [lead] = await tx
          .select({ name: leadSubmissions.name, email: leadSubmissions.email, role: leadSubmissions.role })
          .from(leadSubmissions)
          .where(eq(leadSubmissions.id, deal.leadId))
          .limit(1);
        const { deployment } = await createDeployment(tx, {
          tenantId: order.customerTenantId!,
          schoolId: null,
          enterpriseContractId: fresh?.contractId ?? null,
          subscriptionId: null,
          schoolContact: {
            name: (lead?.name ?? deal.contractingOrganization).slice(0, 200),
            email: lead?.email ?? "",
            role: (lead?.role ?? "Customer contact").slice(0, 80),
          },
          aivoOwnerUserId: deal.salesOwnerId ?? actorOf(order),
          aivoOwnerRole: "SALES",
          launchScope: {},
          objectives: [],
          milestonePlan: {},
          reviewSchedule: [],
          createdBy: actorOf(order),
          now,
        });
        return { deploymentId: deployment.id, reused: false };
      });
      break;

    default:
      return { ok: false, error: `unknown fulfillment step ${String(p.step)}`, retryable: false };
  }
  return result;
}
