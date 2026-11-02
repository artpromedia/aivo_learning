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
    createdAt: iso(q.createdAt),
  };
}

export interface PartnerInventory {
  purchased: number;
  assigned: number;
  redeemed: number;
  remaining: number;
}

export function orderView(o: OrderRow, steps: StepRow[], partnerInventory: PartnerInventory | null) {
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
    status: o.status,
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
    },
    fulfillment,
    partnerInventory,
    customerTenantId: o.customerTenantId ?? null,
    enterpriseContractId: o.enterpriseContractId ?? null,
    fulfillmentRequestedAt: iso(o.fulfillmentRequestedAt),
    activatedAt: iso(o.activatedAt),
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
  const applicable: Record<DealCapability, boolean> = {
    "sales.quote.create": open,
    "sales.quote.issue": open && quotes.some((q) => q.status === "draft"),
    "sales.order.create":
      open && !order && quotes.some((q) => effectiveQuoteStatus(q, now) === "issued"),
    "sales.order.authorize": !!order && order.status === "pending",
    "sales.fulfillment.request": !!order && order.status === "commercially_authorized",
    "sales.fulfillment.retry": steps.some((s) => s.state === "failed" && s.retryable),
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
    quotes: quotes.map((q) => quoteView(q, now)),
    order: order ? orderView(order, steps, inventory) : null,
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

export function isFulfillmentStep(v: unknown): v is SalesFulfillmentStep {
  return typeof v === "string" && (SALES_FULFILLMENT_STEPS as readonly string[]).includes(v);
}
