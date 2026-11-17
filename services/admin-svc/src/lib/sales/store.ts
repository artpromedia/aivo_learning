/**
 * RT-08 — sales workflow reads and wire views.
 *
 * The wire matches apps/platform-admin/src/lib/platform-api/commercial/
 * deals.ts (Deal, QuoteRevision, Order, PriceOption) field for field; the
 * extra fields here are additive. Five things stay apart on the wire: the
 * lead's CRM status is not read at all, quote status, the order's
 * `authorization`, each fulfillment step, and the order's `active` status.
 *
 * Partner inventory is counts only, read from the seat pool the order
 * minted; no learner data is ever loaded.
 */
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  adminAuditLog,
  leadSubmissions,
  resolveActorDisplayNames,
  salesDeals,
  salesFulfillmentSteps,
  salesOrders,
  salesQuotes,
  seatPools,
  SALES_FULFILLMENT_STEPS,
  type SalesFulfillmentStep,
} from "@aivo/db";
import { decidePlatformCapability, type PlatformActorClaims } from "@aivo/security";

/** The deal capabilities the client keys its buttons on, plus the additive authorize. */
export const DEAL_CAPABILITIES = [
  "sales.quote.create",
  "sales.quote.issue",
  "sales.order.create",
  "sales.order.authorize",
  "sales.fulfillment.request",
  "sales.fulfillment.retry",
  "sales.deal.close",
  "sales.order.cancel",
  "sales.order.suspend",
] as const;
export type DealCapability = (typeof DEAL_CAPABILITIES)[number];

/** Audit resource types this workflow writes (and its history reads). */
export const SALES_RESOURCE_TYPES = ["sales_deal", "sales_quote", "sales_order"] as const;

const HISTORY_LIMIT = 50;

export type DealRow = typeof salesDeals.$inferSelect;
export type QuoteRow = typeof salesQuotes.$inferSelect;
export type OrderRow = typeof salesOrders.$inferSelect;
export type StepRow = typeof salesFulfillmentSteps.$inferSelect;

const iso = (v: Date | string | null | undefined): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString();

const dateOnly = (v: Date | string): string =>
  typeof v === "string" ? v.slice(0, 10) : v.toISOString().slice(0, 10);

/** An issued quote past its expiry reads as expired, whether or not a write has recorded it yet. */
export function effectiveQuoteStatus(q: Pick<QuoteRow, "status" | "expiresAt">, now: Date): QuoteRow["status"] {
  if (q.status === "issued" && q.expiresAt && new Date(q.expiresAt).getTime() <= now.getTime()) return "expired";
  return q.status;
}

export function quoteView(q: QuoteRow, now: Date) {
  const validation = (q.validation ?? {}) as { ok?: boolean; issues?: unknown[]; requiresApproval?: boolean };
  return {
    id: q.id,
    revision: q.revision,
    status: effectiveQuoteStatus(q, now),
    lines: q.lines as unknown[],
    currency: q.currency,
    totalMinor: Number(q.totalMinor),
    termStart: dateOnly(q.termStart),
    termEnd: dateOnly(q.termEnd),
    billing: q.billing,
    netTermsDays: q.netTermsDays ?? null,
    poReference: q.poReference ?? null,
    validation: {
      ok: validation.ok === true,
      issues: Array.isArray(validation.issues) ? validation.issues : [],
      requiresApproval: validation.requiresApproval === true,
    },
    expiresAt: iso(q.expiresAt),
    catalogVersion: q.catalogVersion,
    priceDigest: q.priceDigest,
    issuedAt: iso(q.issuedAt),
    acceptedAt: iso(q.acceptedAt),
    customerSignatory: q.customerSignatory ?? null,
    supersededByQuoteId: q.supersededByQuoteId ?? null,
    collaborationLimits: q.collaborationLimits ?? null,
    createdAt: iso(q.createdAt),
  };
}

/** Statuses that end with the order's term (derived on read, see effectiveOrderStatus). */
const TERM_BOUND_STATUSES = new Set([
  "pending",
  "commercially_authorized",
  "provisioning",
  "active",
  "partially_failed",
  "suspended",
]);

/**
 * Order expiry is DERIVED, not swept: an order whose term has ended reads
 * as `expired` from the first instant after `termEnd` (end of day, UTC).
 * Nothing needs to happen at that moment, because access already ends on
 * its own: the enterprise contract's `ends_at` is the term end and every
 * contract-validity check fails closed past it (RT-07,
 * `enterpriseContractCurrentlyValid`), and the tenant subscription the
 * entitlements step provisioned ends at the same instant. A sweep would
 * only rewrite this column, and a late or missed run would show an ended
 * order as active; derivation cannot drift. Every write path checks the
 * effective status, so an expired order cannot be suspended, resumed or
 * fulfilled.
 */
export function effectiveOrderStatus(o: Pick<OrderRow, "status" | "termEnd">, now: Date): OrderRow["status"] {
  if (!TERM_BOUND_STATUSES.has(o.status)) return o.status;
  const end = new Date(`${dateOnly(o.termEnd)}T23:59:59.999Z`).getTime();
  return end < now.getTime() ? "expired" : o.status;
}

export interface PartnerInventory {
  purchased: number;
  assigned: number;
  redeemed: number;
  remaining: number;
}

export function orderView(
  o: OrderRow,
  steps: StepRow[],
  partnerInventory: PartnerInventory | null,
  now: Date = new Date(),
) {
  const byStep = new Map(steps.map((s) => [s.step, s]));
  // Fulfillment exists only once requested; before that the list is empty
  // so nothing reads as "pending provisioning" on an unauthorized order.
  const fulfillment = steps.length
    ? SALES_FULFILLMENT_STEPS.filter((step) => byStep.has(step)).map((step) => {
        const s = byStep.get(step)!;
        return {
          step,
          state: s.state,
          error: s.lastError ?? null,
          errorCode: s.errorCode ?? null,
          retryable: s.state === "failed" && s.retryable,
          attempts: s.attempts,
          generation: s.generation,
          outcome: s.outcome ?? {},
          completedAt: iso(s.completedAt),
        };
      })
    : [];
  return {
    id: o.id,
    reference: o.reference,
    quoteId: o.quoteId,
    status: effectiveOrderStatus(o, now),
    kind: o.kind,
    baseOrderId: o.baseOrderId ?? null,
    seats: o.seats,
    currency: o.currency,
    totalMinor: Number(o.totalMinor),
    termStart: dateOnly(o.termStart),
    termEnd: dateOnly(o.termEnd),
    billing: o.billing,
    authorization: {
      kind: o.authorizationKind ?? null,
      at: iso(o.authorizedAt),
      reference: o.authorizationReference ?? null,
      evidence: o.authorizationEvidence ?? null,
    },
    collaborationLimits: o.collaborationLimits ?? null,
    fulfillment,
    partnerInventory,
    customerTenantId: o.customerTenantId ?? null,
    customerTenantCreated: o.customerTenantCreated,
    // The requested new tenant, without the first admin's address.
    newTenant: o.newTenant
      ? { name: (o.newTenant as any).name ?? null, type: (o.newTenant as any).type ?? null }
      : null,
    enterpriseContractId: o.enterpriseContractId ?? null,
    fulfillmentRequestedAt: iso(o.fulfillmentRequestedAt),
    activatedAt: iso(o.activatedAt),
    cancelledAt: iso(o.cancelledAt),
    cancelReason: o.cancelReason ?? null,
    suspendedAt: iso(o.suspendedAt),
    suspensionReason: o.suspensionReason ?? null,
    resumedAt: iso(o.resumedAt),
    version: o.version,
  };
}

/** Which deal capabilities the caller holds AND the deal's state allows. */
export function dealCapabilities(
  claims: PlatformActorClaims,
  deal: DealRow,
  quotes: QuoteRow[],
  order: OrderRow | null,
  steps: StepRow[],
  now: Date,
): DealCapability[] {
  const open = deal.pipeline !== "closed_won" && deal.pipeline !== "closed_lost";
  const status = order ? effectiveOrderStatus(order, now) : null;
  const applicable: Record<DealCapability, boolean> = {
    "sales.quote.create": open,
    "sales.quote.issue": open && quotes.some((q) => q.status === "draft"),
    "sales.order.create":
      open && !order && quotes.some((q) => effectiveQuoteStatus(q, now) === "issued"),
    "sales.order.authorize": status === "pending",
    "sales.fulfillment.request": status === "commercially_authorized",
    "sales.fulfillment.retry":
      (status === "provisioning" || status === "partially_failed") &&
      steps.some((s) => s.state === "failed" && s.retryable),
    "sales.deal.close": open,
    "sales.order.cancel": status === "pending" || status === "commercially_authorized",
    "sales.order.suspend": status === "active" || status === "suspended",
  };
  return DEAL_CAPABILITIES.filter(
    (c) => applicable[c] && decidePlatformCapability(claims, c).allowed,
  );
}

interface HistoryEntry {
  at: string;
  actor: string;
  event: string;
}

/** Recent sales events for a deal, from the hash-chained admin audit log. */
async function loadHistory(
  db: any,
  deal: DealRow,
  quotes: QuoteRow[],
  order: OrderRow | null,
): Promise<HistoryEntry[]> {
  const ids = [deal.id, ...quotes.map((q) => q.id), ...(order ? [order.id] : [])];
  const rows = await db
    .select({
      action: adminAuditLog.action,
      actorId: adminAuditLog.actorId,
      details: adminAuditLog.details,
      createdAt: adminAuditLog.createdAt,
    })
    .from(adminAuditLog)
    .where(
      and(
        inArray(adminAuditLog.resourceType, [...SALES_RESOURCE_TYPES]),
        inArray(adminAuditLog.resourceId, ids),
      ),
    )
    .orderBy(desc(adminAuditLog.createdAt), desc(adminAuditLog.seq))
    .limit(HISTORY_LIMIT);
  const actorIds = rows.map((r: any) => {
    const subject = (r.details as Record<string, unknown> | null)?.subjectActorId;
    return typeof subject === "string" ? subject : r.actorId;
  });
  const names = await resolveActorDisplayNames(db, [...rows.map((r: any) => r.actorId), ...actorIds]);
  return rows.map((r: any) => {
    const details = (r.details ?? {}) as Record<string, unknown>;
    const system = details.executedBy === "admin-svc fulfillment worker";
    return {
      at: iso(r.createdAt)!,
      actor: system ? "Fulfillment worker" : (names.get(r.actorId) ?? "Unknown operator"),
      event: r.action,
    };
  });
}

/** Partner inventory counts from the order's seat pool (null unless a partner deal is provisioned). */
async function loadPartnerInventory(db: any, deal: DealRow, order: OrderRow | null): Promise<PartnerInventory | null> {
  const recipients = Array.isArray(deal.recipients) ? (deal.recipients as Array<{ kind?: string }>) : [];
  if (!order?.customerTenantId || !recipients.some((r) => r?.kind === "partner_beneficiary")) return null;
  const [pool] = await db
    .select({ total: seatPools.total, allocated: seatPools.allocated, used: seatPools.used })
    .from(seatPools)
    .where(eq(seatPools.tenantId, order.customerTenantId))
    .limit(1);
  if (!pool) return null;
  const purchased = order.seats;
  return {
    purchased,
    assigned: pool.allocated,
    redeemed: pool.used,
    remaining: Math.max(0, purchased - pool.allocated),
  };
}

export interface DealBundle {
  deal: DealRow;
  quotes: QuoteRow[];
  order: OrderRow | null;
  steps: StepRow[];
}

export async function loadDealBundle(db: any, dealId: string): Promise<DealBundle | null> {
  const [deal] = await db.select().from(salesDeals).where(eq(salesDeals.id, dealId)).limit(1);
  if (!deal) return null;
  return loadBundleFor(db, deal);
}

export async function loadBundleFor(db: any, deal: DealRow): Promise<DealBundle> {
  const quotes: QuoteRow[] = await db
    .select()
    .from(salesQuotes)
    .where(eq(salesQuotes.dealId, deal.id))
    .orderBy(desc(salesQuotes.revision));
  const [order] = await db.select().from(salesOrders).where(eq(salesOrders.dealId, deal.id)).limit(1);
  const steps: StepRow[] = order
    ? await db.select().from(salesFulfillmentSteps).where(eq(salesFulfillmentSteps.orderId, order.id))
    : [];
  return { deal, quotes, order: order ?? null, steps };
}

export async function dealView(
  db: any,
  bundle: DealBundle,
  claims: PlatformActorClaims,
  now: Date,
  extraHistory: HistoryEntry[] = [],
) {
  const { deal, quotes, order, steps } = bundle;
  const [history, inventory, owner] = await Promise.all([
    loadHistory(db, deal, quotes, order),
    loadPartnerInventory(db, deal, order),
    deal.salesOwnerId ? resolveActorDisplayNames(db, [deal.salesOwnerId]) : Promise.resolve(new Map<string, string>()),
  ]);
  return {
    id: deal.id,
    leadId: deal.leadId,
    version: deal.version,
    salesOwner: deal.salesOwnerId
      ? { id: deal.salesOwnerId, name: owner.get(deal.salesOwnerId) ?? null }
      : null,
    contractingOrganization: deal.contractingOrganization,
    payer: deal.payer,
    recipients: Array.isArray(deal.recipients) ? deal.recipients : [],
    pipeline: deal.pipeline,
    kind: deal.kind,
    baseOrderId: deal.baseOrderId ?? null,
    lostReason: deal.lostReason ?? null,
    closedAt: iso(deal.closedAt),
    quotes: quotes.map((q) => quoteView(q, now)),
    order: order ? orderView(order, steps, inventory, now) : null,
    history: [...extraHistory, ...history].slice(0, HISTORY_LIMIT),
    capabilities: dealCapabilities(claims, deal, quotes, order, steps, now),
    createdAt: iso(deal.createdAt),
    updatedAt: iso(deal.updatedAt),
  };
}

export type DealView = Awaited<ReturnType<typeof dealView>>;

export async function leadExists(db: any, leadId: string) {
  const [lead] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, leadId)).limit(1);
  return lead ?? null;
}

/** Keyset page of a lead's deals, newest first; (created_at ms, id). */
export async function listLeadDeals(
  db: any,
  leadId: string,
  after: { t: string; id: string } | null,
  limit: number,
): Promise<{ rows: DealRow[]; hasMore: boolean }> {
  const createdMs = sql`date_trunc('milliseconds', ${salesDeals.createdAt})`;
  const conds: any[] = [eq(salesDeals.leadId, leadId)];
  if (after) {
    conds.push(sql`(${createdMs}, ${salesDeals.id}) < (${after.t}::timestamptz, ${after.id}::uuid)`);
  }
  const rows: DealRow[] = await db
    .select()
    .from(salesDeals)
    .where(and(...conds))
    .orderBy(desc(createdMs), desc(salesDeals.id))
    .limit(limit + 1);
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}

export async function listOrdersQueue(
  db: any,
  opts: {
    status?: string | null;
    after: { t: string; id: string } | null;
    limit: number;
  },
  claims: PlatformActorClaims,
  now: Date,
): Promise<{ items: any[]; hasMore: boolean; nextCursorArgs: { t: string; id: string } | null }> {
  const createdMs = sql`date_trunc('milliseconds', ${salesOrders.createdAt})`;
  const conds: any[] = [];
  if (opts.status && opts.status !== "all") {
    conds.push(eq(salesOrders.status, opts.status as any));
  }
  if (opts.after) {
    conds.push(sql`(${createdMs}, ${salesOrders.id}) < (${opts.after.t}::timestamptz, ${opts.after.id}::uuid)`);
  }
  const query = db
    .select({
      order: salesOrders,
      deal: salesDeals,
      quote: salesQuotes,
    })
    .from(salesOrders)
    .innerJoin(salesDeals, eq(salesDeals.id, salesOrders.dealId))
    .innerJoin(salesQuotes, eq(salesQuotes.id, salesOrders.quoteId));
  const filtered = conds.length ? query.where(and(...conds)) : query;
  const rows: Array<{ order: OrderRow; deal: DealRow; quote: QuoteRow }> = await filtered
    .orderBy(desc(createdMs), desc(salesOrders.id))
    .limit(opts.limit + 1);

  const hasMore = rows.length > opts.limit;
  const page = rows.slice(0, opts.limit);
  const orderIds = page.map((r) => r.order.id);
  const allSteps: StepRow[] = orderIds.length
    ? await db.select().from(salesFulfillmentSteps).where(inArray(salesFulfillmentSteps.orderId, orderIds))
    : [];
  const stepsByOrder = new Map<string, StepRow[]>();
  for (const s of allSteps) {
    const arr = stepsByOrder.get(s.orderId) ?? [];
    arr.push(s);
    stepsByOrder.set(s.orderId, arr);
  }

  const items = await Promise.all(
    page.map(async ({ order, deal, quote }) => {
      const steps = stepsByOrder.get(order.id) ?? [];
      const inventory = await loadPartnerInventory(db, deal, order);
      const view = orderView(order, steps, inventory, now);
      return {
        ...view,
        dealId: deal.id,
        leadId: deal.leadId,
        contractingOrganization: deal.contractingOrganization,
        payer: deal.payer,
        quoteRevision: quote.revision,
        quoteAcceptedAt: iso(quote.acceptedAt),
        poReference: quote.poReference ?? null,
        netTermsDays: quote.netTermsDays ?? null,
        customerSignatory: quote.customerSignatory ?? null,
        capabilities: dealCapabilities(claims, deal, [quote], order, steps, now),
        createdAt: iso(order.createdAt),
      };
    }),
  );

  const last = page[page.length - 1];
  return {
    items,
    hasMore,
    nextCursorArgs: last ? { t: iso(last.order.createdAt)!, id: last.order.id } : null,
  };
}

export function isFulfillmentStep(v: unknown): v is SalesFulfillmentStep {
  return typeof v === "string" && (SALES_FULFILLMENT_STEPS as readonly string[]).includes(v);
}
