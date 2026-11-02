/**
 * Price campaign console — domain layer (round-2 S2).
 *
 * A price campaign is the DISCOUNT `billing_coupons` row the household
 * quote, both checkouts and the RT-01 reservation lifecycle already
 * evaluate, plus its console lifecycle record (`billing_price_campaigns`,
 * drizzle/0379). Nothing here prices a checkout; it only:
 *
 *   - validates console drafts against what checkout can actually charge
 *     (a whole-number percentage on the first charge, web and household
 *     checkout only) and refuses the rest instead of storing promises;
 *   - converts the operator's wall-clock window in an IANA timezone into the
 *     UTC instants the coupon row is evaluated by;
 *   - derives the console status (draft | scheduled | active | ended |
 *     revoked) from the lifecycle and the window;
 *   - reads usage from `billing_discount_reservations` and outcomes ONLY from
 *     the redemption ledger's "succeeded" rows that a provider-confirmed
 *     consumption wrote (RT-01) — never from redeem-call counts;
 *   - gates checkout/quote eligibility by plan and channel for codes that
 *     have a campaign row (codes without one behave exactly as before);
 *   - pushes the provider coupon through the SAME function checkout uses
 *     (`ensureStripeCouponForDiscount`) and reports the outcome truthfully.
 */
import { sql } from "drizzle-orm";
import {
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  isPlanId,
  isSelfServePlan,
  listAmountCentsForPlan,
  type SelfServePlanId,
} from "@aivo/billing-entitlements";
import { asRows, type Rows } from "./coupon-store.js";

// ── Vocabulary (matches apps/platform-admin commercial/campaigns.ts) ─────────

export const CAMPAIGN_STATUSES = ["draft", "scheduled", "active", "ended", "revoked"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type CampaignLifecycle = "draft" | "published" | "revoked";

export const CAMPAIGN_CHANNELS = ["web_checkout", "household_checkout", "apple", "google"] as const;
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number];
/** Channels whose checkout evaluates billing_coupons + reservations today.
 *  App-store purchases are priced by Apple/Google offer codes, which this
 *  service does not create, so a campaign there would be a promise nobody
 *  keeps. */
export const SUPPORTED_CHANNELS: readonly CampaignChannel[] = ["web_checkout", "household_checkout"];

/** Per-record action strings the console reads (`Campaign.capabilities`). */
export type CampaignActionCapability = "campaign.draft" | "campaign.publish" | "campaign.revoke";

export const MAX_NAME_LENGTH = 200;
export const MAX_REDEMPTIONS_CAP = 10_000_000;
const CODE_RE = /^[A-Z0-9_-]{3,40}$/;
const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const ZONED_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

// ── Window (wall clock in an IANA timezone ⇄ UTC instant) ────────────────────

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz.trim() || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

interface WallClock {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

function wallClockAt(ms: number, tz: string): WallClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour") % 24, mi: get("minute"), s: get("second") };
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
export function formatWallClock(c: WallClock): string {
  return `${pad(c.y, 4)}-${pad(c.mo)}-${pad(c.d)}T${pad(c.h)}:${pad(c.mi)}:${pad(c.s)}`;
}

function offsetMs(ms: number, tz: string): number {
  const c = wallClockAt(ms, tz);
  return Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi, c.s) - Math.floor(ms / 1000) * 1000;
}

/**
 * Resolve one window bound. Accepts the console's wall-clock form
 * (`YYYY-MM-DDTHH:mm[:ss]`, interpreted in `tz`) or an ISO instant with an
 * explicit offset/Z. Returns the UTC instant plus the wall clock in `tz`;
 * null when unparseable or when the wall clock does not exist in `tz` (a
 * daylight-saving gap). An ambiguous fall-back hour resolves to its first
 * occurrence.
 */
export function resolveWindowBound(
  value: unknown,
  tz: string,
): { utc: Date; local: string } | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (ZONED_RE.test(v)) {
    const ms = Date.parse(v);
    if (!Number.isFinite(ms)) return null;
    return { utc: new Date(ms), local: formatWallClock(wallClockAt(ms, tz)) };
  }
  const m = LOCAL_RE.exec(v);
  if (!m) return null;
  const want: WallClock = {
    y: Number(m[1]),
    mo: Number(m[2]),
    d: Number(m[3]),
    h: Number(m[4]),
    mi: Number(m[5]),
    s: Number(m[6] ?? "0"),
  };
  if (want.mo < 1 || want.mo > 12 || want.d < 1 || want.d > 31 || want.h > 23 || want.mi > 59 || want.s > 59) {
    return null;
  }
  const guess = Date.UTC(want.y, want.mo - 1, want.d, want.h, want.mi, want.s);
  // Earliest of the candidate offsets first, so an ambiguous hour resolves
  // to its first occurrence deterministically.
  const candidates = [...new Set([offsetMs(guess, tz), offsetMs(guess - 86_400_000, tz), offsetMs(guess + 86_400_000, tz)])]
    .map((o) => guess - o)
    .sort((a, b) => a - b);
  const wanted = formatWallClock(want);
  for (const t of candidates) {
    if (formatWallClock(wallClockAt(t, tz)) === wanted) return { utc: new Date(t), local: wanted };
  }
  return null;
}

// ── Draft validation ─────────────────────────────────────────────────────────

export interface CampaignDraft {
  name: string;
  templateKey: string | null;
  percentOff: number;
  code: string;
  planIds: SelfServePlanId[];
  channels: CampaignChannel[];
  timezone: string;
  startsAt: Date;
  endsAt: Date;
  startsLocal: string;
  endsLocal: string;
  maxRedemptions: number | null;
  maxPerCustomer: number | null;
}

export interface DraftRefusal {
  status: 422;
  code: string;
  field: string;
  error: string;
}

const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function limitValue(v: unknown): number | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_REDEMPTIONS_CAP) return v;
  return undefined;
}

/**
 * Validate the console's CampaignDraftInput. Refuses (422, typed) every
 * value checkout cannot honour rather than storing it.
 */
export function parseCampaignDraft(
  body: unknown,
  now: Date = new Date(),
): { ok: true; draft: CampaignDraft } | { ok: false; refusal: DraftRefusal } {
  const no = (code: string, field: string, error: string) => ({
    ok: false as const,
    refusal: { status: 422 as const, code, field, error },
  });
  const b = obj(body);
  if (!b) return no("invalid_body", "", "The request body must be a JSON object.");

  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!name || name.length > MAX_NAME_LENGTH) {
    return no("invalid_name", "name", `Give the campaign a name of 1–${MAX_NAME_LENGTH} characters.`);
  }

  let templateKey: string | null = null;
  if (b.templateKey !== null && b.templateKey !== undefined) {
    if (typeof b.templateKey !== "string" || !campaignTemplates().some((t) => t.key === b.templateKey)) {
      return no("unknown_template", "templateKey", "That template does not exist; omit it or pick one from the template list.");
    }
    templateKey = b.templateKey;
  }

  const offer = obj(b.offer);
  if (!offer) return no("invalid_offer", "offer", "Choose an offer.");
  if (offer.kind === "amount_off") {
    return no(
      "offer_unsupported",
      "offer.kind",
      "Fixed-amount offers are not supported: checkout applies campaign discounts as a whole-number percentage.",
    );
  }
  if (offer.kind !== "percent_off") return no("invalid_offer", "offer.kind", "The offer kind must be percent_off.");
  const percentOff = offer.percentOff;
  if (typeof percentOff !== "number" || !Number.isInteger(percentOff) || percentOff < 1 || percentOff > 100) {
    return no("invalid_offer", "offer.percentOff", "The percentage must be a whole number from 1 to 100.");
  }

  const code = typeof b.code === "string" ? b.code.trim().toUpperCase() : "";
  if (!CODE_RE.test(code)) {
    return no("invalid_code", "code", "The code must be 3–40 letters, numbers, dashes or underscores.");
  }

  const elig = obj(b.eligibility);
  if (!elig) return no("invalid_eligibility", "eligibility", "Choose eligible plans and checkout channels.");
  const rawPlans = Array.isArray(elig.planIds) ? elig.planIds : null;
  if (!rawPlans || rawPlans.length === 0) {
    return no("invalid_plan", "eligibility.planIds", "List at least one eligible plan.");
  }
  const planIds: SelfServePlanId[] = [];
  for (const p of rawPlans) {
    if (typeof p !== "string" || !isPlanId(p) || !isSelfServePlan(p)) {
      return no(
        "invalid_plan",
        "eligibility.planIds",
        `Only self-serve plans can carry a price campaign (${selfServePlanIds().join(", ")}).`,
      );
    }
    if (!planIds.includes(p)) planIds.push(p);
  }
  const rawChannels = Array.isArray(elig.channels) ? elig.channels : null;
  if (!rawChannels || rawChannels.length === 0) {
    return no("invalid_channel", "eligibility.channels", "Choose at least one checkout channel.");
  }
  const channels: CampaignChannel[] = [];
  for (const c of rawChannels) {
    if (typeof c !== "string" || !(CAMPAIGN_CHANNELS as readonly string[]).includes(c)) {
      return no("invalid_channel", "eligibility.channels", `Unknown checkout channel ${JSON.stringify(c)}.`);
    }
    if (!SUPPORTED_CHANNELS.includes(c as CampaignChannel)) {
      return no(
        "channel_unsupported",
        "eligibility.channels",
        "App Store and Google Play purchases are priced by the stores; billing cannot apply a campaign there.",
      );
    }
    if (!channels.includes(c as CampaignChannel)) channels.push(c as CampaignChannel);
  }

  const win = obj(b.window);
  if (!win) return no("invalid_window", "window", "Choose a start, an end and a timezone.");
  if (!isValidTimeZone(win.timezone)) {
    return no("invalid_timezone", "window.timezone", "The timezone must be an IANA name such as America/New_York.");
  }
  const tz = win.timezone;
  const start = resolveWindowBound(win.startsAt, tz);
  if (!start) {
    return no("invalid_window", "window.startsAt", "The start is not a valid date and time in that timezone.");
  }
  const end = resolveWindowBound(win.endsAt, tz);
  if (!end) return no("invalid_window", "window.endsAt", "The end is not a valid date and time in that timezone.");
  if (end.utc.getTime() <= start.utc.getTime()) {
    return no("window_order", "window.endsAt", "The end must be after the start.");
  }
  if (end.utc.getTime() <= now.getTime()) {
    return no("window_in_past", "window.endsAt", "The end has already passed.");
  }

  const lim = obj(b.limits) ?? {};
  const maxRedemptions = limitValue(lim.maxRedemptions);
  if (maxRedemptions === undefined) {
    return no("invalid_limit", "limits.maxRedemptions", "The total limit must be a whole number of at least 1, or empty for no cap.");
  }
  const maxPerCustomer = limitValue(lim.maxPerCustomer);
  if (maxPerCustomer === undefined) {
    return no("invalid_limit", "limits.maxPerCustomer", "The per-customer limit must be a whole number of at least 1, or empty for no cap.");
  }

  const dur = obj(b.duration);
  if (dur && dur.kind !== undefined && dur.kind !== "once") {
    return no(
      "duration_unsupported",
      "duration.kind",
      "Campaign discounts apply to the first charge only; renewals bill at the regular price.",
    );
  }
  if (dur && dur.months !== null && dur.months !== undefined) {
    return no("duration_unsupported", "duration.months", "A first-charge offer has no month count.");
  }

  return {
    ok: true,
    draft: {
      name,
      templateKey,
      percentOff,
      code,
      planIds,
      channels,
      timezone: tz,
      startsAt: start.utc,
      endsAt: end.utc,
      startsLocal: start.local,
      endsLocal: end.local,
      maxRedemptions,
      maxPerCustomer,
    },
  };
}

// ── Templates (derived from the plan catalog; no invented numbers) ───────────

export interface CampaignTemplate {
  key: string;
  name: string;
  description: string;
  catalogVersion: string;
  defaults: {
    eligibility: { planIds: SelfServePlanId[]; channels: CampaignChannel[] };
    duration: { kind: "once"; months: null };
    offerKinds: Array<"percent_off">;
  };
  listPrices: Array<{ planId: SelfServePlanId; interval: "monthly" | "annual"; amountMinor: number; currency: string }>;
}

function selfServePlanIds(): SelfServePlanId[] {
  return (Object.keys(PLAN_CATALOG) as Array<keyof typeof PLAN_CATALOG>).filter(
    (id): id is SelfServePlanId => isSelfServePlan(id) && PLAN_CATALOG[id].active,
  );
}

function money(minor: number, currency: string): string {
  return `${currency === "USD" ? "$" : `${currency} `}${(minor / 100).toFixed(2)}`;
}

/**
 * The read-only catalogue the console instantiates drafts from: one
 * first-charge template per self-serve plan plus one covering all of them.
 * Every number is read from the plan catalog (list price per interval);
 * none proposes a discount amount or a date.
 */
export function campaignTemplates(): CampaignTemplate[] {
  const ids = selfServePlanIds();
  const pricesFor = (planIds: SelfServePlanId[]) =>
    planIds.flatMap((planId) =>
      (["monthly", "annual"] as const).map((interval) => ({
        planId,
        interval,
        amountMinor: listAmountCentsForPlan(planId, interval),
        currency: PLAN_CATALOG[planId].currency ?? "USD",
      })),
    );
  const make = (key: string, name: string, planIds: SelfServePlanId[]): CampaignTemplate => {
    const prices = pricesFor(planIds);
    const priceText = planIds
      .map((id) => {
        const p = prices.filter((x) => x.planId === id);
        const m = p.find((x) => x.interval === "monthly")!;
        const a = p.find((x) => x.interval === "annual")!;
        return `${PLAN_CATALOG[id].displayName} lists at ${money(m.amountMinor, m.currency)}/month or ${money(a.amountMinor, a.currency)}/year per learner`;
      })
      .join("; ");
    return {
      key,
      name,
      description: `A percentage off the first charge at web and household checkout; renewals bill at list price. ${priceText} (plan catalog ${PLAN_CATALOG_VERSION}).`,
      catalogVersion: PLAN_CATALOG_VERSION,
      defaults: {
        eligibility: { planIds, channels: [...SUPPORTED_CHANNELS] },
        duration: { kind: "once", months: null },
        offerKinds: ["percent_off"],
      },
      listPrices: prices,
    };
  };
  return [
    ...ids.map((id) => make(`first_charge_${id}`, `${PLAN_CATALOG[id].displayName} first-charge offer`, [id])),
    make("first_charge_all_self_serve", "All self-serve plans first-charge offer", ids),
  ];
}

// ── Status ───────────────────────────────────────────────────────────────────

export function deriveCampaignStatus(
  lifecycle: string,
  startsAt: Date | null,
  endsAt: Date | null,
  now: Date = new Date(),
): CampaignStatus {
  if (lifecycle === "revoked") return "revoked";
  if (lifecycle !== "published") return "draft"; // unknown lifecycle fails closed
  if (startsAt && now.getTime() < startsAt.getTime()) return "scheduled";
  if (endsAt && now.getTime() >= endsAt.getTime()) return "ended";
  return "active";
}

// ── Metrics (reservations + ledger only) ─────────────────────────────────────

export interface CampaignMetrics {
  usage: { reserved: number; confirmed: number; released: number; expired: number };
  outcomes: { paidOrders: number; discountMinor: number; netRevenueMinor: number; currency: string } | null;
  outcomesStatus:
    | { state: "reconciled" }
    | { state: "incomplete"; reason: "amounts_missing" | "mixed_currencies"; unpricedOrders: number };
  sourceAsOf: string | null;
}

const toIso = (v: unknown): string | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
};

/**
 * Usage from `billing_discount_reservations`; outcomes from ledger rows
 * with status "succeeded" that a provider-confirmed consumption wrote
 * (details carry `reservationId`). A hold past its expiry that the sweep
 * has not reached yet counts as expired, not reserved. Outcomes are null
 * when any confirmed order lacks provider amounts or currencies differ:
 * a partial sum is never presented as revenue.
 */
export async function loadCampaignMetrics(
  db: any,
  codes: string[],
  fallbackCurrency: (code: string) => string,
): Promise<Map<string, CampaignMetrics>> {
  const out = new Map<string, CampaignMetrics>();
  if (codes.length === 0) return out;
  const list = sql.join(codes.map((c) => sql`${c}`), sql`, `);
  const usageRows = asRows(
    (await db.execute(sql`
      SELECT code,
        COUNT(*) FILTER (WHERE status IN ('reserved', 'checkout_created') AND expires_at > NOW())::int AS reserved,
        COUNT(*) FILTER (WHERE status = 'consumed')::int AS confirmed,
        COUNT(*) FILTER (WHERE status = 'released')::int AS released,
        COUNT(*) FILTER (WHERE status = 'expired'
          OR (status IN ('reserved', 'checkout_created') AND expires_at <= NOW()))::int AS expired,
        MAX(GREATEST(created_at, COALESCE(consumed_at, created_at), COALESCE(released_at, created_at))) AS as_of
      FROM billing_discount_reservations
      WHERE code IN (${list})
      GROUP BY code
    `)) as Rows,
  );
  const ledgerRows = asRows(
    (await db.execute(sql`
      SELECT code,
        COUNT(*)::int AS paid_orders,
        COUNT(*) FILTER (WHERE details->>'amountDiscountCents' IS NULL
          OR details->>'amountTotalCents' IS NULL
          OR details->>'currency' IS NULL)::int AS unpriced,
        COALESCE(SUM((details->>'amountDiscountCents')::bigint), 0)::bigint AS discount_minor,
        COALESCE(SUM((details->>'amountTotalCents')::bigint), 0)::bigint AS net_minor,
        COUNT(DISTINCT UPPER(details->>'currency'))::int AS currency_count,
        MIN(UPPER(details->>'currency')) AS currency,
        MAX(redeemed_at) AS as_of
      FROM billing_coupon_redemptions
      WHERE code IN (${list})
        AND status = 'succeeded'
        AND coupon_type = 'DISCOUNT'
        AND details ? 'reservationId'
      GROUP BY code
    `)) as Rows,
  );
  const usageBy = new Map(usageRows.map((r) => [String(r.code), r]));
  const ledgerBy = new Map(ledgerRows.map((r) => [String(r.code), r]));
  for (const code of codes) {
    const u = usageBy.get(code);
    const l = ledgerBy.get(code);
    const paidOrders = Number(l?.paid_orders ?? 0);
    const unpriced = Number(l?.unpriced ?? 0);
    const currencyCount = Number(l?.currency_count ?? 0);
    let outcomes: CampaignMetrics["outcomes"] = null;
    let outcomesStatus: CampaignMetrics["outcomesStatus"] = { state: "reconciled" };
    if (unpriced > 0) {
      outcomesStatus = { state: "incomplete", reason: "amounts_missing", unpricedOrders: unpriced };
    } else if (currencyCount > 1) {
      outcomesStatus = { state: "incomplete", reason: "mixed_currencies", unpricedOrders: 0 };
    } else {
      outcomes = {
        paidOrders,
        discountMinor: Number(l?.discount_minor ?? 0),
        netRevenueMinor: Number(l?.net_minor ?? 0),
        currency: l?.currency ? String(l.currency) : fallbackCurrency(code),
      };
    }
    const asOfs = [toIso(u?.as_of), toIso(l?.as_of)].filter((x): x is string => !!x).sort();
    out.set(code, {
      usage: {
        reserved: Number(u?.reserved ?? 0),
        confirmed: Number(u?.confirmed ?? 0),
        released: Number(u?.released ?? 0),
        expired: Number(u?.expired ?? 0),
      },
      outcomes,
      outcomesStatus,
      sourceAsOf: asOfs.length ? asOfs[asOfs.length - 1] : null,
    });
  }
  return out;
}

// ── Checkout / quote eligibility gate ────────────────────────────────────────

export type CampaignGateReason = "inactive" | "plan_not_eligible" | "channel_not_eligible";

/**
 * Plan/channel eligibility for a code that has a console campaign row.
 * Returns null when the code has no campaign row (legacy DISCOUNT coupons
 * keep their previous behaviour) or when the plan and channel are eligible.
 */
export async function priceCampaignGate(
  db: any,
  code: string,
  ctx: { planId: string; channel: CampaignChannel },
): Promise<CampaignGateReason | null> {
  const rows = asRows(
    (await db.execute(sql`
      SELECT lifecycle, plan_ids, channels
      FROM billing_price_campaigns
      WHERE code = UPPER(TRIM(${code}))
      LIMIT 1
    `)) as Rows,
  );
  const row = rows[0];
  if (!row) return null;
  if (row.lifecycle !== "published") return "inactive";
  const plans: string[] = Array.isArray(row.plan_ids) ? row.plan_ids : [];
  const channels: string[] = Array.isArray(row.channels) ? row.channels : [];
  if (!plans.includes(ctx.planId)) return "plan_not_eligible";
  if (!channels.includes(ctx.channel)) return "channel_not_eligible";
  return null;
}

// ── Provider sync ────────────────────────────────────────────────────────────

export type ProviderSyncResult =
  | { ok: true; objectId: string }
  | { ok: false; error: string };

/**
 * Push the provider coupon for a campaign through the SAME function the
 * checkout path uses, so the object checkout attaches is exactly the one the
 * console reports. Only a returned provider object id counts as synced; any
 * thrown error is a failure with a sanitized message (never a raw payload).
 */
export async function pushProviderCoupon(
  code: string,
  percentOff: number,
  ensure: (code: string, pct: number) => Promise<string>,
): Promise<ProviderSyncResult> {
  try {
    const id = await ensure(code, percentOff);
    if (typeof id !== "string" || !id) return { ok: false, error: "The payment provider returned no coupon id." };
    return { ok: true, objectId: id };
  } catch (err: any) {
    if (err?.name === "StripeNotConfiguredError") {
      return { ok: false, error: "The payment provider is not configured in this environment." };
    }
    const kind = typeof err?.type === "string" ? err.type : "provider_error";
    const code = typeof err?.code === "string" ? ` (${err.code})` : "";
    const status = typeof err?.statusCode === "number" ? ` HTTP ${err.statusCode}` : "";
    return { ok: false, error: `The payment provider refused or did not answer: ${kind}${code}${status}.`.slice(0, 300) };
  }
}
