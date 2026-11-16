import { bffGet, bffMutate } from "../client";
import type { Result } from "../types";

/**
 * Sales-led deals, versioned quotes and orders (Prompt 3 §Sales workspace)
 * over the contract requested in docs/commercial/frontend-consumer-contract.md
 * §C. Not re-exported from `../index` until admin-svc ships it.
 *
 * The UI keeps five things apart that the audit found conflated: CRM lead
 * status ("won"), quote issue/acceptance, commercial authorization (payment
 * or approved net terms), fulfillment, and activation. Partner inventory is
 * counts only — no beneficiary learner data travels on this wire.
 */

export type QuoteStatus = "draft" | "issued" | "accepted" | "superseded" | "expired";
export type OrderStatus =
  | "pending"
  | "commercially_authorized"
  | "provisioning"
  | "active"
  | "partially_failed"
  | "suspended"
  | "expired"
  | "cancelled";
export type FulfillmentStep = "contract" | "collaboration_limits" | "seat_pool" | "entitlements" | "deployment";
export type DealCapability =
  | "sales.quote.create"
  | "sales.quote.issue"
  | "sales.order.create"
  | "sales.order.authorize"
  | "sales.fulfillment.request"
  | "sales.fulfillment.retry"
  | "sales.deal.close"
  | "sales.order.cancel"
  | "sales.order.suspend";

export interface QuoteLine {
  offerId: string;
  offerVersion: string;
  label: string;
  seats: number;
  unitMinor: number;
  discountMinor: number;
  totalMinor: number;
}
export interface QuoteRevision {
  id: string;
  revision: number;
  status: QuoteStatus;
  lines: QuoteLine[];
  currency: string;
  termStart: string;
  termEnd: string;
  billing: "card" | "invoice_net_terms";
  netTermsDays: number | null;
  poReference: string | null;
  validation: { ok: boolean; issues: { code: string; message: string }[]; requiresApproval: boolean };
  expiresAt: string | null;
}
export interface Order {
  id: string;
  reference: string;
  quoteId: string;
  status: OrderStatus;
  kind?: "new" | "expansion" | "renewal";
  billing?: "card" | "invoice_net_terms";
  seats?: number;
  currency?: string;
  totalMinor?: number;
  customerTenantId?: string | null;
  authorization: {
    kind: "payment" | "net_terms" | null;
    at: string | null;
    reference?: string | null;
    evidence?: string | null;
  };
  fulfillment: { step: FulfillmentStep; state: "pending" | "done" | "failed"; error: string | null; retryable: boolean }[];
  partnerInventory: { purchased: number; assigned: number; redeemed: number; remaining: number } | null;
}
export interface OrdersQueueItem extends Order {
  dealId: string;
  leadId: string;
  contractingOrganization: string;
  payer: string;
  quoteRevision: number;
  quoteAcceptedAt: string | null;
  poReference: string | null;
  netTermsDays: number | null;
  customerSignatory: string | null;
  capabilities: DealCapability[];
  createdAt: string | null;
}
export interface Deal {
  id: string;
  leadId: string;
  version: number;
  salesOwner: string | null;
  contractingOrganization: string;
  payer: string;
  recipients: { name: string; kind: "district" | "school" | "partner_beneficiary" }[];
  pipeline: "discovery" | "quoting" | "negotiation" | "closed_won" | "closed_lost";
  quotes: QuoteRevision[];
  order: Order | null;
  history: { at: string; actor: string; event: string }[];
  capabilities: DealCapability[];
}
export interface PriceOption {
  offerId: string;
  offerVersion: string;
  label: string;
  unitMinor: number;
  currency: string;
  minSeats: number;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const nameOf = (v: unknown): string => (typeof v === "string" ? v : str(obj(v).name));

const QUOTE_STATUSES = ["draft", "issued", "accepted", "superseded", "expired"] as const;
const ORDER_STATUSES = [
  "pending", "commercially_authorized", "provisioning", "active", "partially_failed", "suspended", "expired", "cancelled",
] as const;
const STEPS = ["contract", "collaboration_limits", "seat_pool", "entitlements", "deployment"] as const;

function adaptQuote(v: unknown): QuoteRevision {
  const q = obj(v);
  const val = obj(q.validation);
  return {
    id: str(q.id),
    revision: num(q.revision),
    status: oneOf(q.status, QUOTE_STATUSES, "draft"),
    lines: arr(q.lines).map((l) => {
      const o = obj(l);
      return {
        offerId: str(o.offerId), offerVersion: str(o.offerVersion), label: str(o.label), seats: num(o.seats),
        unitMinor: num(o.unitMinor), discountMinor: num(o.discountMinor), totalMinor: num(o.totalMinor),
      };
    }),
    currency: str(q.currency, "USD"),
    termStart: str(q.termStart),
    termEnd: str(q.termEnd),
    billing: q.billing === "invoice_net_terms" ? "invoice_net_terms" : "card",
    netTermsDays: typeof q.netTermsDays === "number" ? q.netTermsDays : null,
    poReference: strOrNull(q.poReference),
    // A quote with no validation block is treated as NOT valid.
    validation: {
      ok: val.ok === true,
      issues: arr(val.issues).map((i) => ({ code: str(obj(i).code), message: str(obj(i).message) })),
      requiresApproval: val.requiresApproval === true,
    },
    expiresAt: strOrNull(q.expiresAt),
  };
}

function adaptOrder(v: unknown): Order | null {
  if (v == null) return null;
  const o = obj(v);
  const auth = obj(o.authorization);
  const inv = o.partnerInventory == null ? null : obj(o.partnerInventory);
  return {
    id: str(o.id),
    reference: str(o.reference),
    quoteId: str(o.quoteId),
    status: oneOf(o.status, ORDER_STATUSES, "pending"),
    ...(o.kind === "new" || o.kind === "expansion" || o.kind === "renewal" ? { kind: o.kind } : {}),
    ...(o.billing === "card" || o.billing === "invoice_net_terms" ? { billing: o.billing } : {}),
    ...(typeof o.seats === "number" ? { seats: o.seats } : {}),
    ...(typeof o.currency === "string" ? { currency: o.currency } : {}),
    ...(typeof o.totalMinor === "number" ? { totalMinor: o.totalMinor } : {}),
    ...(o.customerTenantId !== undefined ? { customerTenantId: strOrNull(o.customerTenantId) } : {}),
    authorization: {
      kind: auth.kind === "payment" || auth.kind === "net_terms" ? auth.kind : null,
      at: strOrNull(auth.at),
      ...(auth.reference !== undefined ? { reference: strOrNull(auth.reference) } : {}),
      ...(auth.evidence !== undefined ? { evidence: strOrNull(auth.evidence) } : {}),
    },
    fulfillment: arr(o.fulfillment).map((f) => {
      const s = obj(f);
      return {
        step: oneOf(s.step, STEPS, "contract"),
        state: oneOf(s.state, ["pending", "done", "failed"] as const, "pending"),
        error: strOrNull(s.error),
        retryable: s.retryable === true,
      };
    }),
    partnerInventory: inv
      ? { purchased: num(inv.purchased), assigned: num(inv.assigned), redeemed: num(inv.redeemed), remaining: num(inv.remaining) }
      : null,
  };
}

export function adaptOrdersQueueItem(v: unknown): OrdersQueueItem {
  const o = obj(v);
  const base = adaptOrder(v)!;
  return {
    ...base,
    dealId: str(o.dealId),
    leadId: str(o.leadId),
    contractingOrganization: nameOf(o.contractingOrganization),
    payer: nameOf(o.payer),
    quoteRevision: num(o.quoteRevision),
    quoteAcceptedAt: strOrNull(o.quoteAcceptedAt),
    poReference: strOrNull(o.poReference),
    netTermsDays: typeof o.netTermsDays === "number" ? o.netTermsDays : null,
    customerSignatory: strOrNull(o.customerSignatory),
    capabilities: arr(o.capabilities).filter((c): c is DealCapability => typeof c === "string") as DealCapability[],
    createdAt: strOrNull(o.createdAt),
  };
}

export function adaptDeal(v: unknown): Deal {
  const d = obj(v);
  return {
    id: str(d.id),
    leadId: str(d.leadId),
    version: num(d.version),
    salesOwner: d.salesOwner == null ? null : nameOf(d.salesOwner),
    contractingOrganization: nameOf(d.contractingOrganization),
    payer: nameOf(d.payer),
    recipients: arr(d.recipients).map((r) => {
      const o = obj(r);
      return { name: str(o.name), kind: oneOf(o.kind, ["district", "school", "partner_beneficiary"] as const, "school") };
    }),
    pipeline: oneOf(d.pipeline, ["discovery", "quoting", "negotiation", "closed_won", "closed_lost"] as const, "discovery"),
    quotes: arr(d.quotes).map(adaptQuote).sort((a, b) => b.revision - a.revision),
    order: adaptOrder(d.order),
    history: arr(d.history).map((h) => {
      const o = obj(h);
      return { at: str(o.at), actor: str(o.actor), event: str(o.event) };
    }),
    capabilities: arr(d.capabilities).filter((c): c is DealCapability => typeof c === "string") as DealCapability[],
  };
}

const ADMIN = "admin/api/admin-svc";

export const listDealsForLead = (leadId: string): Promise<Result<Deal[]>> =>
  bffGet<Deal[]>(`${ADMIN}/leads/${encodeURIComponent(leadId)}/deals`, () => null, (w) => {
    const o = obj(w);
    const items = Array.isArray(w) ? w : arr(o.items ?? o.data);
    return items.map(adaptDeal);
  });

export const listOrdersQueue = (params?: {
  status?: string;
  cursor?: string | null;
  limit?: number;
}): Promise<Result<{ items: OrdersQueueItem[]; nextCursor: string | null }>> => {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.cursor) sp.set("cursor", params.cursor);
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  return bffGet<{ items: OrdersQueueItem[]; nextCursor: string | null }>(
    `${ADMIN}/orders${qs ? `?${qs}` : ""}`,
    () => null,
    (w) => {
      const o = obj(w);
      return {
        items: arr(o.items ?? o.data).map(adaptOrdersQueueItem),
        nextCursor: strOrNull(o.nextCursor),
      };
    },
  );
};

export const listPriceOptions = (): Promise<Result<PriceOption[]>> =>
  bffGet<PriceOption[]>(`${ADMIN}/sales/price-options`, () => null, (w) =>
    (Array.isArray(w) ? w : arr(obj(w).items)).map((p) => {
      const o = obj(p);
      return {
        offerId: str(o.offerId), offerVersion: str(o.offerVersion), label: str(o.label),
        unitMinor: num(o.unitMinor), currency: str(o.currency, "USD"), minSeats: num(o.minSeats, 1),
      };
    }),
  );

export const createDealFromLead = (leadId: string, idempotencyKey?: string) =>
  bffMutate<unknown>("POST", `${ADMIN}/deals`, { leadId }, undefined, idempotencyKey ? { idempotencyKey } : undefined);

export interface QuoteDraftInput {
  expectedVersion: number;
  lines: { offerId: string; offerVersion: string; seats: number }[];
  termStart: string;
  termEnd: string;
  billing: "card" | "invoice_net_terms";
  netTermsDays: number | null;
  poReference: string | null;
}
export const createQuoteRevision = (dealId: string, input: QuoteDraftInput, idempotencyKey?: string) =>
  bffMutate<unknown>(
    "POST",
    `${ADMIN}/deals/${encodeURIComponent(dealId)}/quotes`,
    input,
    undefined,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

export const issueQuote = (
  quoteId: string,
  input?: { expectedVersion?: number },
  stepUpToken?: string,
  idempotencyKey?: string,
) =>
  bffMutate<unknown>(
    "POST",
    `${ADMIN}/quotes/${encodeURIComponent(quoteId)}/issue`,
    input?.expectedVersion !== undefined ? { expectedVersion: input.expectedVersion } : {},
    stepUpToken,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

export const acceptQuote = (
  quoteId: string,
  input: { customerSignatory: string; acceptanceReference?: string | null },
  idempotencyKey?: string,
) =>
  bffMutate<unknown>(
    "POST",
    `${ADMIN}/quotes/${encodeURIComponent(quoteId)}/accept`,
    input,
    undefined,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

export const authorizeOrder = (
  orderId: string,
  input: { kind: "payment" | "net_terms"; reference: string; note?: string | null },
  stepUpToken?: string,
  idempotencyKey?: string,
) =>
  bffMutate<unknown>(
    "POST",
    `${ADMIN}/orders/${encodeURIComponent(orderId)}/authorize`,
    input,
    stepUpToken,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

export const requestFulfillment = (
  orderId: string,
  input: {
    tenantId?: string;
    newTenant?: {
      name?: string | null;
      type?: "B2B_DISTRICT" | "B2B_NONPROFIT" | "B2B_FOUNDATION";
      firstAdmin: { name: string; email: string };
    };
  },
  stepUpToken?: string,
  idempotencyKey?: string,
) =>
  bffMutate<unknown>(
    "POST",
    `${ADMIN}/orders/${encodeURIComponent(orderId)}/fulfillment`,
    input,
    stepUpToken,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

export const retryFulfillment = (orderId: string, step: FulfillmentStep, idempotencyKey?: string) =>
  bffMutate<unknown>(
    "POST",
    `${ADMIN}/orders/${encodeURIComponent(orderId)}/fulfillment/retry`,
    { step },
    undefined,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

/** Has the customer actually been commercially authorized? CRM "won" is NOT this. */
export const isCommerciallyAuthorized = (o: Order | null): boolean =>
  !!o && o.authorization.kind !== null && o.authorization.at !== null;
