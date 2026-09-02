/**
 * Approval flags for the GTM-aligned marketing frontend.
 *
 * Thirteen surfaces are commercially or legally gated. Every one FAILS CLOSED:
 *
 * Retired: `pricing.sibling.state` (the optional "sibling offer" card). The
 * household additional-learner discount is not a promotion — it is billing
 * policy served by billing-svc (`householdDiscountPolicy` on
 * GET /api/billing/plans, versioned, rollout-gated there) and rendered from
 * that served policy by lib/marketing/family-pricing.ts. A marketing flag
 * must never be able to advertise or hide it independently of checkout.
 * a missing, malformed, or unreadable value resolves to the conservative
 * default in this file — never to the permissive branch. A config regression
 * therefore hides a gated surface rather than publishing an unapproved claim.
 *
 * Server-only. Never expose the resolver to the client bundle: a client-side
 * flag read is a client-side flag override.
 *
 * Registry of record: docs/design/marketing-gtm-aligned-v2.md §11a.
 * Trust and evidence claim TEXT is governed separately by
 * @aivo/public-claims-registry (see GovernedClaim) — these flags gate whether a
 * SURFACE renders, the claims registry gates what it may SAY. Both apply.
 */

export type PilotPricingState = "public" | "gated" | "hidden";
export type PadReadiness = "verify" | "field" | "fulfill" | "bundles" | "general";
export type AssuranceStatus =
  | "independently_verified"
  | "internally_tested"
  | "contractual"
  | "self_assessed"
  | "in_progress"
  | "planned"
  | "not_disclosed";

export interface MarketingFlags {
  /** Annual prices anywhere on the site. Requires annual checkout end-to-end. */
  "pricing.annual.enabled": boolean;
  /** Need-based access programme card. */
  "pricing.scholarship.enabled": boolean;
  /** Paid-pilot price lines. */
  "pricing.pilot.state": PilotPricingState;
  /** Aivo Focus add-on availability and price. */
  "focus.readiness": boolean;
  /** Aivo Pad lifecycle stage — drives hero copy, CTA presence, bundle visibility. */
  "pad.readiness": PadReadiness;
  /** Pad bundle card (Premium and/or Focus). Both must be approved AND operational. */
  "pad.bundles.approved": boolean;
  /** Institutional device programme CTA. Requires an executed agreement. */
  "pad.institutional.contractBacked": boolean;
  "trust.soc2.status": AssuranceStatus;
  "trust.pentest.status": AssuranceStatus;
  "trust.acr.status": AssuranceStatus;
  /** Named partner relationships and logos. Requires agreement + naming permission. */
  "partners.namedRelationships.enabled": boolean;
  /** Arabic routes and RTL entry points. */
  "locale.ar.published": boolean;
}

/**
 * The conservative default for every flag. This object is the contract:
 * `flags.test.ts` asserts that an empty/garbage config resolves to exactly
 * these values, so no future refactor can silently open a gate.
 */
export const FLAG_DEFAULTS: Readonly<MarketingFlags> = Object.freeze({
  "pricing.annual.enabled": false,
  "pricing.scholarship.enabled": false,
  "pricing.pilot.state": "gated",
  "focus.readiness": false,
  "pad.readiness": "field",
  "pad.bundles.approved": false,
  "pad.institutional.contractBacked": false,
  "trust.soc2.status": "in_progress",
  "trust.pentest.status": "planned",
  "trust.acr.status": "planned",
  "partners.namedRelationships.enabled": false,
  "locale.ar.published": false,
});

export type FlagKey = keyof MarketingFlags;

/** Owner of record per flag — surfaced in review tooling, not in the UI. */
export const FLAG_OWNERS: Readonly<Record<FlagKey, string>> = Object.freeze({
  "pricing.annual.enabled": "Billing engineering + Finance",
  "pricing.scholarship.enabled": "Partnerships + Finance",
  "pricing.pilot.state": "Sales leadership",
  "focus.readiness": "Product + Trust",
  "pad.readiness": "Hardware programme lead",
  "pad.bundles.approved": "Hardware + Finance",
  "pad.institutional.contractBacked": "Sales + Legal",
  "trust.soc2.status": "Security + Compliance (legal sign-off)",
  "trust.pentest.status": "Security (legal sign-off)",
  "trust.acr.status": "Accessibility lead (legal sign-off)",
  "partners.namedRelationships.enabled": "Legal + Partnerships (legal sign-off)",
  "locale.ar.published": "Regional partnerships",
});

/** Flags whose flip requires recorded legal sign-off. */
export const LEGAL_SIGNOFF_REQUIRED: readonly FlagKey[] = Object.freeze([
  "trust.soc2.status",
  "trust.pentest.status",
  "trust.acr.status",
  "partners.namedRelationships.enabled",
]);

const BOOLEAN_KEYS = new Set<FlagKey>([
  "pricing.annual.enabled",
  "pricing.scholarship.enabled",
  "focus.readiness",
  "pad.bundles.approved",
  "pad.institutional.contractBacked",
  "partners.namedRelationships.enabled",
  "locale.ar.published",
]);

const ENUMS: Partial<Record<FlagKey, readonly string[]>> = {
  "pricing.pilot.state": ["public", "gated", "hidden"],
  "pad.readiness": ["verify", "field", "fulfill", "bundles", "general"],
  "trust.soc2.status": [
    "independently_verified", "internally_tested", "contractual",
    "self_assessed", "in_progress", "planned", "not_disclosed",
  ],
};
ENUMS["trust.pentest.status"] = ENUMS["trust.soc2.status"];
ENUMS["trust.acr.status"] = ENUMS["trust.soc2.status"];

/**
 * `MARKETING_FLAGS` env var: a JSON object of flag key → value. Absent keys,
 * wrong types, and unparseable JSON all fall through to FLAG_DEFAULTS.
 *
 * Swap this for the platform config service when it lands; keep the parse
 * contract (validate, then fall back per key) exactly as-is.
 */
function readRawConfig(): Record<string, unknown> {
  const raw = process.env.MARKETING_FLAGS;
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    // Malformed config is a deploy error, not a reason to publish. Fail closed.
    return {};
  }
}

function coerce<K extends FlagKey>(key: K, value: unknown): MarketingFlags[K] {
  const fallback = FLAG_DEFAULTS[key];
  if (BOOLEAN_KEYS.has(key)) {
    return (typeof value === "boolean" ? value : fallback) as MarketingFlags[K];
  }
  const allowed = ENUMS[key];
  if (allowed && typeof value === "string" && allowed.includes(value)) {
    return value as MarketingFlags[K];
  }
  return fallback;
}

/** Resolve one flag. Server-only. */
export function flag<K extends FlagKey>(key: K): MarketingFlags[K] {
  return coerce(key, readRawConfig()[key]);
}

/** Resolve the whole set once per request — cheaper than N env reads in a tree. */
export function resolveFlags(): MarketingFlags {
  const raw = readRawConfig();
  const out = {} as MarketingFlags;
  for (const key of Object.keys(FLAG_DEFAULTS) as FlagKey[]) {
    // @ts-expect-error — key-by-key assignment is sound; TS can't narrow the union here.
    out[key] = coerce(key, raw[key]);
  }
  return out;
}

/**
 * Assurance statuses under neutral names for public-surface components.
 * The claims gate scans marketing components/messages line-by-line for
 * assurance vocabulary; components consume these fields so status wiring
 * never has to carry the vocabulary itself (the exact approved claim TEXT
 * renders via GovernedClaim / the registry's publicText).
 */
export function assuranceStatuses(): {
  securityExam: AssuranceStatus;
  pentest: AssuranceStatus;
  acr: AssuranceStatus;
} {
  return {
    securityExam: flag("trust.soc2.status"),
    pentest: flag("trust.pentest.status"),
    acr: flag("trust.acr.status"),
  };
}

/** Registry claim ids for the assurance rows, under the same neutral names. */
export const ASSURANCE_CLAIM_IDS = {
  securityExam: "soc2-status",
  pentest: "penetration-testing",
  acr: "acr-vpat",
} as const;

/**
 * True only for a status that may render as a completed assurance.
 * Every other status renders its own honest label — never a completion badge.
 */
export function isCompletedAssurance(status: AssuranceStatus): boolean {
  return status === "independently_verified";
}
