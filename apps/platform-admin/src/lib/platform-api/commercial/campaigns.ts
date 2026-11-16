import { bffGet, bffMutate } from "../client";
import type { Result } from "../types";

/**
 * Seasonal price campaigns (Prompt 3 §Campaign console) over the billing-svc
 * campaign contract requested in docs/commercial/frontend-consumer-contract.md
 * §A. Deliberately NOT re-exported from `../index`: until billing-svc ships
 * these routes the console renders an explicit "not available" state, and the
 * backend's final names replace the ones below.
 *
 * Price campaigns are distinct from PROVISIONING/SUBSCRIPTION grants (those
 * stay in the coupons console). Outcomes are read only from the server's
 * provider-invoice reconciliation — never inferred from code lookups.
 */

export const CAMPAIGN_STATUSES = ["draft", "scheduled", "active", "ended", "revoked"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type ProviderSyncState = "not_required" | "pending" | "synced" | "failed";
export const CAMPAIGN_CHANNELS = ["web_checkout", "household_checkout", "apple", "google"] as const;
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number];
export type CampaignCapability =
  | "campaign.draft"
  | "campaign.publish"
  | "campaign.revoke"
  | "campaign.exception.approve";

export type CampaignOffer =
  | { kind: "percent_off"; percentOff: number }
  | { kind: "amount_off"; amountOffMinor: number; currency: string };

export interface Campaign {
  id: string;
  version: number;
  name: string;
  templateKey: string | null;
  status: CampaignStatus;
  providerSync: { state: ProviderSyncState; error: string | null; syncedAt: string | null };
  offer: CampaignOffer;
  codes: { mode: "public"; code: string } | { mode: "bulk"; generated: number };
  eligibility: { planIds: string[]; channels: CampaignChannel[]; currencies: string[]; customerRestriction: string };
  window: { startsAt: string; endsAt: string; timezone: string };
  limits: { maxRedemptions: number | null; maxPerCustomer: number | null };
  duration: { kind: "once" | "repeating" | "forever"; months: number | null };
  usage: { reserved: number; confirmed: number; released: number; expired: number };
  outcomes: { paidOrders: number; discountMinor: number; netRevenueMinor: number; currency: string } | null;
  capabilities: CampaignCapability[];
}

export interface CampaignTemplate {
  key: string;
  name: string;
  description: string;
}

export interface CampaignDraftInput {
  name: string;
  templateKey: string | null;
  offer: CampaignOffer;
  code: string;
  eligibility: { planIds: string[]; channels: CampaignChannel[] };
  window: { startsAt: string; endsAt: string; timezone: string };
  limits: { maxRedemptions: number | null; maxPerCustomer: number | null };
  duration: { kind: "once" | "repeating" | "forever"; months: number | null };
}

const BASE = "billing/api/billing/admin/campaigns";

const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T =>
  allowed.includes(v as T) ? (v as T) : d;

function adaptOffer(v: unknown): CampaignOffer {
  const o = obj(v);
  if (o.kind === "amount_off") {
    return { kind: "amount_off", amountOffMinor: num(o.amountOffMinor), currency: str(o.currency, "USD") };
  }
  return { kind: "percent_off", percentOff: num(o.percentOff) };
}

/** Unknown statuses fail closed to `draft` (not purchasable) rather than `active`. */
export function adaptCampaign(v: unknown): Campaign {
  const w = obj(v);
  const sync = obj(w.providerSync);
  const codes = obj(w.codes);
  const elig = obj(w.eligibility);
  const win = obj(w.window);
  const lim = obj(w.limits);
  const dur = obj(w.duration);
  const use = obj(w.usage);
  const out = w.outcomes == null ? null : obj(w.outcomes);
  return {
    id: str(w.id),
    version: num(w.version),
    name: str(w.name),
    templateKey: typeof w.templateKey === "string" ? w.templateKey : null,
    status: oneOf(w.status, CAMPAIGN_STATUSES, "draft"),
    providerSync: {
      state: oneOf(sync.state, ["not_required", "pending", "synced", "failed"] as const, "pending"),
      error: typeof sync.error === "string" ? sync.error : null,
      syncedAt: typeof sync.syncedAt === "string" ? sync.syncedAt : null,
    },
    offer: adaptOffer(w.offer),
    codes:
      codes.mode === "bulk"
        ? { mode: "bulk", generated: num(codes.generated) }
        : { mode: "public", code: str(codes.code) },
    eligibility: {
      planIds: strs(elig.planIds),
      channels: strs(elig.channels).filter((c): c is CampaignChannel =>
        (CAMPAIGN_CHANNELS as readonly string[]).includes(c),
      ),
      currencies: strs(elig.currencies),
      customerRestriction: str(elig.customerRestriction, "none"),
    },
    window: { startsAt: str(win.startsAt), endsAt: str(win.endsAt), timezone: str(win.timezone, "UTC") },
    limits: { maxRedemptions: numOrNull(lim.maxRedemptions), maxPerCustomer: numOrNull(lim.maxPerCustomer) },
    duration: {
      kind: oneOf(dur.kind, ["once", "repeating", "forever"] as const, "once"),
      months: numOrNull(dur.months),
    },
    usage: { reserved: num(use.reserved), confirmed: num(use.confirmed), released: num(use.released), expired: num(use.expired) },
    outcomes: out
      ? {
          paidOrders: num(out.paidOrders),
          discountMinor: num(out.discountMinor),
          netRevenueMinor: num(out.netRevenueMinor),
          currency: str(out.currency, "USD"),
        }
      : null,
    capabilities: strs(w.capabilities) as CampaignCapability[],
  };
}

const list = (v: unknown): unknown[] => {
  if (Array.isArray(v)) return v;
  const o = obj(v);
  return Array.isArray(o.items) ? o.items : Array.isArray(o.data) ? o.data : [];
};

export const listCampaigns = (): Promise<Result<Campaign[]>> =>
  bffGet<Campaign[]>(BASE, () => [], (w) => list(w).map(adaptCampaign));

export const listCampaignTemplates = (): Promise<Result<CampaignTemplate[]>> =>
  bffGet<CampaignTemplate[]>("billing/api/billing/admin/campaign-templates", () => [], (w) =>
    list(w).map((t) => {
      const o = obj(t);
      return { key: str(o.key), name: str(o.name), description: str(o.description) };
    }),
  );

export const createCampaignDraft = (input: CampaignDraftInput, idempotencyKey?: string) =>
  bffMutate<unknown>("POST", BASE, input, undefined, idempotencyKey ? { idempotencyKey } : undefined);

export const publishCampaign = (
  id: string,
  expectedVersion: number,
  stepUpToken?: string,
  idempotencyKey?: string,
) =>
  bffMutate<unknown>(
    "POST",
    `${BASE}/${encodeURIComponent(id)}/publish`,
    { expectedVersion },
    stepUpToken,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

export const revokeCampaign = (
  id: string,
  expectedVersion: number,
  stepUpToken?: string,
  idempotencyKey?: string,
  reason?: string,
) =>
  bffMutate<unknown>(
    "POST",
    `${BASE}/${encodeURIComponent(id)}/revoke`,
    reason ? { expectedVersion, reason } : { expectedVersion },
    stepUpToken,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

export const retryCampaignSync = (id: string, idempotencyKey?: string) =>
  bffMutate<unknown>(
    "POST",
    `${BASE}/${encodeURIComponent(id)}/sync`,
    {},
    undefined,
    idempotencyKey ? { idempotencyKey } : undefined,
  );

/** 404/405/501 mean the route has not shipped yet; distinct from denial/outage. */
export function isRouteUnavailable(r: Result<unknown>): boolean {
  return r.status === "error" && ["HTTP_404", "HTTP_405", "HTTP_501"].includes(r.error);
}

export function campaignErrorText(r: Result<unknown>, verb: string): string {
  if (r.status !== "error") return "";
  const code = r.code ?? r.error;
  switch (code) {
    case "NETWORK":
      return "Network error — nothing was changed. Retry when you're back online.";
    case "SESSION_EXPIRED":
    case "HTTP_401":
      return "Your session has expired — sign in again, then retry.";
    case "HTTP_403":
      return "You don't have permission to do this. Ask a platform admin.";
    case "VERSION_CONFLICT":
    case "HTTP_409":
      return "This campaign changed since you loaded it. Reload to see the latest version.";
    case "APPROVAL_REQUIRED":
      return "This change needs approval from a second operator before it takes effect.";
    case "step_up_required":
      return "Confirm your identity (step-up) and retry.";
    default:
      return `${verb} failed (${r.error}).`;
  }
}
