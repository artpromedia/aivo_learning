/**
 * RT-08 — server-side quote pricing.
 *
 * The client sends offer references and seat counts only; every amount on
 * a quote is computed here. The one price source is the canonical catalog
 * in @aivo/billing-entitlements:
 *
 *   - the offer is the catalog's `enterprise` plan (`PLAN_CATALOG.enterprise`,
 *     version `PLAN_CATALOG_VERSION`) — the only plan this workflow can
 *     fulfil (contract + seat pool + tenant entitlement);
 *   - its unit price is the enterprise per-seat monthly list rate
 *     (`SEAT_LIST_RATE_CENTS.enterprise`, the number billing-svc's MRR/ARR
 *     rollup uses), in `SEAT_LIST_RATE_CURRENCY`.
 *
 * The consumer plans (Pro, Premium) are priced per learner for self-serve
 * household checkout and are not offered here: nothing in this workflow
 * could provision them.
 *
 * Discounts: none. There is no discount-approval policy to apply, so
 * `discountMinor` is always 0 and `requiresApproval` is always false; a
 * negotiated price needs that policy first.
 */
import { createHash } from "node:crypto";
import {
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  SEAT_LIST_RATE_CENTS,
  SEAT_LIST_RATE_CURRENCY,
} from "@aivo/billing-entitlements";

export const ENTERPRISE_OFFER_ID = "enterprise";
/** How long an issued quote stays acceptable. */
export const QUOTE_VALIDITY_DAYS = 30;
/** billing-svc's provisioning write refuses a duration above 3650 days. */
export const MAX_PROVISION_DAYS = 3650;
export const MAX_SEATS = 1_000_000;
export const MAX_NET_TERMS_DAYS = 120;
export const MAX_LINES = 10;

const DAY_MS = 86_400_000;

export interface PriceOption {
  offerId: string;
  offerVersion: string;
  label: string;
  unitMinor: number;
  currency: string;
  minSeats: number;
  /** Additive: the unit price is per seat, per this interval. */
  interval: "month";
  /** Additive: where the price comes from. */
  priceSource: string;
}

/** The offers a quote may reference, priced from the canonical catalog. */
export function priceOptions(): PriceOption[] {
  const plan = PLAN_CATALOG.enterprise;
  const unit = SEAT_LIST_RATE_CENTS.enterprise;
  if (!plan?.active || typeof unit !== "number" || !Number.isInteger(unit)) return [];
  return [
    {
      offerId: ENTERPRISE_OFFER_ID,
      offerVersion: plan.version,
      label: `${plan.displayName} — per seat, per month`,
      unitMinor: unit,
      currency: SEAT_LIST_RATE_CURRENCY,
      minSeats: 1,
      interval: "month",
      priceSource: "@aivo/billing-entitlements SEAT_LIST_RATE_CENTS.enterprise",
    },
  ];
}

export const catalogVersion = (): string => PLAN_CATALOG_VERSION;

export interface QuoteLineInput {
  offerId: string;
  offerVersion: string;
  seats: number;
}

export interface QuoteLine {
  offerId: string;
  offerVersion: string;
  label: string;
  seats: number;
  unitMinor: number;
  /** Additive: billed months in the term (partial months round up). */
  termMonths: number;
  discountMinor: number;
  totalMinor: number;
}

/**
 * Per-learner collaboration limits a quote carries into the contract. The
 * field names are the enterprise contract's (and the collaboration-limits
 * PUT's). A number is a hard cap; `null` is unlimited for that role. The
 * four per-learner caps are always explicit — Enterprise limits are never
 * silently unlimited (spec §16).
 */
export interface QuoteCollaborationLimits {
  parentsPerLearner: number | null;
  caregiversPerLearner: number | null;
  parentInvitedTherapistsPerLearner: number | null;
  parentInvitedTeachersPerLearner: number | null;
  districtAssignedTeachers: number | null;
  districtAssignedTherapists: number | null;
  /** Where the values came from: "draft" (sent on the revision),
   *  "contract" (the base contract's current limits) or
   *  "catalog:premium@<version>" (the catalog default, see below). */
  source: string;
}

export const COLLABORATION_LIMIT_FIELDS = [
  "parentsPerLearner",
  "caregiversPerLearner",
  "parentInvitedTherapistsPerLearner",
  "parentInvitedTeachersPerLearner",
] as const;
const DISTRICT_LIMIT_FIELDS = ["districtAssignedTeachers", "districtAssignedTherapists"] as const;

/**
 * The default limits a new quote starts from. The enterprise plan carries
 * no numbers of its own (`PLAN_CATALOG.enterprise.collaborationLimits` is
 * all null = "resolve from the contract"), so the default is the most
 * generous catalog plan that does define explicit caps — Premium (one
 * primary parent plus one more, two caregivers, two parent-invited
 * therapists, two parent-invited teachers) — never "unlimited". District-
 * assigned staff stay uncapped (null), as the collaboration-limits PUT
 * defaults them. The draft can override every value.
 */
export function defaultCollaborationLimits(): QuoteCollaborationLimits {
  const p = PLAN_CATALOG.premium.collaborationLimits;
  return {
    parentsPerLearner: p.parent,
    caregiversPerLearner: p.caregiver,
    parentInvitedTherapistsPerLearner: p.therapist,
    parentInvitedTeachersPerLearner: p.teacher,
    districtAssignedTeachers: null,
    districtAssignedTherapists: null,
    source: `catalog:premium@${PLAN_CATALOG.premium.version}`,
  };
}

const capOf = (v: unknown): { ok: true; value: number | null } | { ok: false } =>
  v === null
    ? { ok: true, value: null }
    : typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1000
      ? { ok: true, value: v }
      : { ok: false };

/** Explicit limits sent on a draft (422 `invalid_collaboration_limits` otherwise). */
export function parseCollaborationLimits(raw: unknown): QuoteCollaborationLimits {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new QuoteInputError("invalid_collaboration_limits", "collaborationLimits", "collaborationLimits must be an object");
  }
  const r = raw as Record<string, unknown>;
  const out: Record<string, number | null> = {};
  for (const f of COLLABORATION_LIMIT_FIELDS) {
    if (!(f in r)) {
      throw new QuoteInputError(
        "invalid_collaboration_limits",
        `collaborationLimits.${f}`,
        `${f} is required: an integer cap (0–1000) or null (unlimited), never a default`,
      );
    }
    const c = capOf(r[f]);
    if (!c.ok) throw new QuoteInputError("invalid_collaboration_limits", `collaborationLimits.${f}`, `${f} must be an integer 0–1000 or null`);
    out[f] = c.value;
  }
  for (const f of DISTRICT_LIMIT_FIELDS) {
    const c = capOf(r[f] ?? null);
    if (!c.ok) throw new QuoteInputError("invalid_collaboration_limits", `collaborationLimits.${f}`, `${f} must be an integer 0–1000 or null`);
    out[f] = c.value;
  }
  return { ...(out as Omit<QuoteCollaborationLimits, "source">), source: "draft" };
}

export interface QuoteDraft {
  lines: QuoteLineInput[];
  termStart: string;
  termEnd: string;
  billing: "card" | "invoice_net_terms";
  netTermsDays: number | null;
  poReference: string | null;
  /** Resolved before pricing: the draft's own limits, or a default. */
  collaborationLimits: QuoteCollaborationLimits;
}

export interface ValidationIssue {
  code: string;
  message: string;
}

export interface QuoteValidation {
  ok: boolean;
  issues: ValidationIssue[];
  requiresApproval: boolean;
}

export interface PricedQuote {
  lines: QuoteLine[];
  currency: string;
  totalMinor: number;
  termMonths: number;
  catalogVersion: string;
  validation: QuoteValidation;
  priceDigest: string;
}

/** A 422 the route returns as `{error:"validation", code, field, message}`. */
export class QuoteInputError extends Error {
  constructor(
    readonly code: string,
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

/** The offer version the client quoted is not the catalog's current one (409). */
export class OfferVersionStaleError extends Error {
  constructor(
    readonly offerId: string,
    readonly sent: string,
    readonly current: string,
  ) {
    super(`offer ${offerId} is at version ${current}, not ${sent}`);
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(raw: unknown, field: string): string {
  if (typeof raw !== "string" || !DATE_RE.test(raw)) {
    throw new QuoteInputError("invalid_term", field, `${field} must be a date (YYYY-MM-DD)`);
  }
  const d = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) {
    throw new QuoteInputError("invalid_term", field, `${field} is not a real calendar date`);
  }
  return raw;
}

const CLIENT_PRICE_KEYS = ["unitMinor", "discountMinor", "totalMinor", "price", "amount", "amountMinor", "unitPrice"];

/**
 * Structural validation of a draft body (422 on failure). Client-supplied
 * prices are refused outright: amounts are the server's to compute.
 */
export function parseQuoteDraft(
  body: Record<string, unknown>,
  defaultLimits: QuoteCollaborationLimits = defaultCollaborationLimits(),
): QuoteDraft {
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > MAX_LINES) {
    throw new QuoteInputError("invalid_lines", "lines", `lines must hold 1–${MAX_LINES} offer references`);
  }
  const seen = new Set<string>();
  const lines: QuoteLineInput[] = body.lines.map((raw, i) => {
    const l = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    for (const k of CLIENT_PRICE_KEYS) {
      if (k in l) {
        throw new QuoteInputError(
          "client_price_refused",
          `lines[${i}].${k}`,
          "prices are calculated by the server; send offerId, offerVersion and seats only",
        );
      }
    }
    if (typeof l.offerId !== "string" || !l.offerId.trim()) {
      throw new QuoteInputError("invalid_lines", `lines[${i}].offerId`, "offerId is required");
    }
    if (typeof l.offerVersion !== "string" || !l.offerVersion.trim()) {
      throw new QuoteInputError("invalid_lines", `lines[${i}].offerVersion`, "offerVersion is required");
    }
    if (typeof l.seats !== "number" || !Number.isInteger(l.seats) || l.seats < 1 || l.seats > MAX_SEATS) {
      throw new QuoteInputError("invalid_seats", `lines[${i}].seats`, `seats must be a whole number from 1 to ${MAX_SEATS}`);
    }
    const key = l.offerId.trim();
    if (seen.has(key)) {
      throw new QuoteInputError("duplicate_line", `lines[${i}].offerId`, "each offer may appear on one line only");
    }
    seen.add(key);
    return { offerId: key, offerVersion: l.offerVersion.trim(), seats: l.seats };
  });

  const termStart = parseDate(body.termStart, "termStart");
  const termEnd = parseDate(body.termEnd, "termEnd");
  if (termEnd <= termStart) {
    throw new QuoteInputError("invalid_term", "termEnd", "termEnd must be after termStart");
  }

  if (body.billing !== "card" && body.billing !== "invoice_net_terms") {
    throw new QuoteInputError("invalid_billing", "billing", 'billing must be "card" or "invoice_net_terms"');
  }
  const billing = body.billing;
  let netTermsDays: number | null = null;
  if (billing === "invoice_net_terms") {
    const n = body.netTermsDays;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_NET_TERMS_DAYS) {
      throw new QuoteInputError(
        "invalid_net_terms",
        "netTermsDays",
        `invoice billing needs netTermsDays, a whole number from 1 to ${MAX_NET_TERMS_DAYS}`,
      );
    }
    netTermsDays = n;
  } else if (body.netTermsDays !== undefined && body.netTermsDays !== null) {
    throw new QuoteInputError("invalid_net_terms", "netTermsDays", "card billing takes no netTermsDays");
  }

  let poReference: string | null = null;
  if (body.poReference !== undefined && body.poReference !== null) {
    if (typeof body.poReference !== "string" || body.poReference.trim().length > 128) {
      throw new QuoteInputError("invalid_po_reference", "poReference", "poReference must be a string of at most 128 characters");
    }
    poReference = body.poReference.trim() || null;
  }

  const collaborationLimits =
    body.collaborationLimits === undefined || body.collaborationLimits === null
      ? defaultLimits
      : parseCollaborationLimits(body.collaborationLimits);

  return { lines, termStart, termEnd, billing, netTermsDays, poReference, collaborationLimits };
}

/**
 * Billed months in [termStart, termEnd] (both inclusive). The term runs to
 * the day after termEnd; whole months are counted and a remaining partial
 * month counts as one. 2027-08-01 → 2028-07-31 is 12 months.
 */
export function termMonths(termStart: string, termEnd: string): number {
  const start = new Date(`${termStart}T00:00:00.000Z`);
  const endExclusive = new Date(new Date(`${termEnd}T00:00:00.000Z`).getTime() + DAY_MS);
  let months =
    (endExclusive.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (endExclusive.getUTCMonth() - start.getUTCMonth());
  const anchor = new Date(start);
  anchor.setUTCMonth(start.getUTCMonth() + months);
  if (anchor.getTime() > endExclusive.getTime()) months -= 1;
  const whole = new Date(start);
  whole.setUTCMonth(start.getUTCMonth() + months);
  if (whole.getTime() < endExclusive.getTime()) months += 1;
  return Math.max(1, months);
}

function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/**
 * Price a draft against the CURRENT catalog. Throws QuoteInputError for an
 * unknown offer and OfferVersionStaleError for a stale offer version; any
 * business-rule problem lands in `validation.issues` (the revision is still
 * saved, and cannot be issued until a valid revision replaces it).
 */
export function priceQuote(draft: QuoteDraft, now: Date, contextIssues: ValidationIssue[] = []): PricedQuote {
  const options = new Map(priceOptions().map((o) => [o.offerId, o]));
  const months = termMonths(draft.termStart, draft.termEnd);
  let currency: string | null = null;
  const lines: QuoteLine[] = draft.lines.map((l, i) => {
    const option = options.get(l.offerId);
    if (!option) {
      throw new QuoteInputError("unknown_offer", `lines[${i}].offerId`, `offer "${l.offerId}" is not in the price options`);
    }
    if (option.offerVersion !== l.offerVersion) {
      throw new OfferVersionStaleError(l.offerId, l.offerVersion, option.offerVersion);
    }
    currency = currency ?? option.currency;
    const totalMinor = option.unitMinor * l.seats * months;
    return {
      offerId: option.offerId,
      offerVersion: option.offerVersion,
      label: option.label,
      seats: l.seats,
      unitMinor: option.unitMinor,
      termMonths: months,
      discountMinor: 0,
      totalMinor,
    };
  });
  const totalMinor = lines.reduce((s, l) => s + l.totalMinor, 0);

  const issues: ValidationIssue[] = [];
  if (!Number.isSafeInteger(totalMinor)) {
    issues.push({ code: "total_out_of_range", message: "The quote total is too large to bill." });
  }
  const today = now.toISOString().slice(0, 10);
  if (draft.termStart < today) {
    issues.push({ code: "term_start_in_past", message: "The term starts before today; choose a start date from today on." });
  }
  const endMs = new Date(`${draft.termEnd}T23:59:59.999Z`).getTime();
  if (endMs - now.getTime() > MAX_PROVISION_DAYS * DAY_MS) {
    issues.push({
      code: "term_exceeds_provisioning_limit",
      message: `The term ends more than ${MAX_PROVISION_DAYS} days from today, which billing cannot provision.`,
    });
  }

  issues.push(...contextIssues);

  const version = catalogVersion();
  // Fixed key order: the stored jsonb comes back with its keys reordered,
  // and the digest must not depend on that.
  const l = draft.collaborationLimits;
  const limits = [...COLLABORATION_LIMIT_FIELDS, ...DISTRICT_LIMIT_FIELDS].map((f) => [f, l[f] ?? null]);
  const priced = {
    catalogVersion: version,
    currency: currency ?? SEAT_LIST_RATE_CURRENCY,
    lines,
    termStart: draft.termStart,
    termEnd: draft.termEnd,
    billing: draft.billing,
    netTermsDays: draft.netTermsDays,
    poReference: draft.poReference,
    totalMinor,
    // The limits are contract terms: they are frozen with the price.
    collaborationLimits: limits,
  };
  return {
    lines,
    currency: priced.currency,
    totalMinor,
    termMonths: months,
    catalogVersion: version,
    validation: { ok: issues.length === 0, issues, requiresApproval: false },
    priceDigest: digest(priced),
  };
}

/**
 * Issues that depend on the contract an expansion or renewal builds on:
 *  - an expansion adds seats within the current contract term, so its term
 *    may not end after the contract does;
 *  - a renewal exists to extend the term, so its term must end after the
 *    contract's current end.
 */
export function contractContextIssues(
  kind: string,
  contractEndsAt: Date | string | null,
  termEnd: string,
): ValidationIssue[] {
  if (kind === "new" || !contractEndsAt) return [];
  const contractEnd = new Date(contractEndsAt).getTime();
  const quotedEnd = new Date(`${termEnd}T23:59:59.999Z`).getTime();
  const contractDay = new Date(contractEndsAt).toISOString().slice(0, 10);
  if (kind === "expansion" && quotedEnd > contractEnd) {
    return [
      {
        code: "expansion_term_beyond_contract",
        message: `An expansion adds seats within the current term, which ends ${contractDay}; quote a renewal to extend it.`,
      },
    ];
  }
  if (kind === "renewal" && quotedEnd <= contractEnd) {
    return [{ code: "renewal_does_not_extend", message: `A renewal must end after the current term (${contractDay}).` }];
  }
  return [];
}

/** Issued-quote expiry: issue time + QUOTE_VALIDITY_DAYS. */
export function quoteExpiry(issuedAt: Date): Date {
  return new Date(issuedAt.getTime() + QUOTE_VALIDITY_DAYS * DAY_MS);
}

/** Days of tenant entitlement for an order: now → end of termEnd, clamped. */
export function entitlementDays(termEnd: string, now: Date): number | null {
  const end = new Date(`${termEnd}T23:59:59.999Z`).getTime();
  if (end <= now.getTime()) return null;
  return Math.min(MAX_PROVISION_DAYS, Math.max(1, Math.ceil((end - now.getTime()) / DAY_MS)));
}
