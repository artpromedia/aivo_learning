import "server-only";

import { z } from "zod";
import { serviceBaseUrl } from "@/lib/services/registry";

/**
 * Server-side reader of the SERVED public billing catalog
 * (`GET ${BILLING_SVC_URL}/api/billing/plans`, unauthenticated by design).
 *
 * Marketing surfaces must never advertise a household discount ladder or an
 * annual price that checkout will not grant. billing-svc resolves the ladder
 * through the same rollout flag pricing honors, so the ONLY drift-free source
 * for "what discount is live" is the catalog billing-svc itself serves — not a
 * re-implementation of its flag logic in the web app. This module is that
 * read, with:
 *
 *   - runtime schema validation (zod): a malformed policy or plan list fails
 *     CLOSED (`malformed`) rather than rendering a partially-parsed ladder;
 *   - a bounded timeout and a short in-process memo, so public pages neither
 *     hang on billing-svc nor hammer it per request;
 *   - an explicit `unconfigured` state for topologies without billing-svc
 *     (local PGlite dev, some e2e lanes) so callers render the deliberate
 *     degraded copy instead of zeros.
 *
 * Nothing here invents a number. The caller (lib/marketing/family-pricing.ts)
 * cross-checks the served amounts against the canonical PLAN_CATALOG and
 * degrades the whole page on any disagreement.
 */

const tierSchema = z
  .object({
    paidLearnerPositionFrom: z.number().int().min(1),
    paidLearnerPositionTo: z.number().int().min(1).nullable(),
    percentageOff: z.number().int().min(0).max(100),
  })
  .passthrough();

const policySchema = z
  .object({
    version: z.string().min(1),
    tiers: z.array(tierSchema).min(1),
  })
  .passthrough();

const planSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().optional(),
    version: z.string().min(1).optional(),
    offerVersion: z.string().min(1).optional(),
    amountCents: z.number().int().min(0).nullable().optional(),
    annualAmountCents: z.number().int().min(0).nullable().optional(),
    selfServeCheckout: z.boolean().optional(),
    trialDays: z.number().int().min(0).optional(),
    requiresPaymentMethodForTrial: z.boolean().optional(),
    trialTermsStatus: z.string().optional(),
    trialPromotable: z.boolean().optional(),
    collaborationLimits: z
      .object({
        parent: z.number().int().min(0).nullable().optional(),
        caregiver: z.number().int().min(0).nullable().optional(),
        therapist: z.number().int().min(0).nullable().optional(),
        teacher: z.number().int().min(0).nullable().optional(),
      })
      .passthrough()
      .optional(),
    homeworkHelper: z
      .object({
        access: z.enum(["unavailable", "limited", "unlimited"]),
        monthlyActiveSeconds: z.number().int().min(0).nullable(),
        monthlyMinutes: z.number().int().min(0).nullable().optional(),
        drawsOnWeeklyLearningPool: z.boolean(),
      })
      .passthrough()
      .nullable()
      .optional(),
    parentIepReport: z
      .object({
        access: z.enum(["unavailable", "included"]),
        cadence: z.enum(["none", "on_demand", "monthly", "weekly"]),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

const addonSchema = z
  .object({
    id: z.string().min(1),
    amountCents: z.number().int().min(0).optional(),
    active: z.boolean().optional(),
    selfServeCheckout: z.boolean().optional(),
  })
  .passthrough();

const catalogSchema = z
  .object({
    offerVersion: z.string().min(1).optional(),
    plans: z.array(planSchema).min(1),
    addons: z.array(addonSchema).optional(),
    householdDiscountPolicy: policySchema.optional(),
  })
  .passthrough();

export type ServedPlan = z.infer<typeof planSchema>;
export type ServedAddon = z.infer<typeof addonSchema>;
export type ServedHouseholdTier = z.infer<typeof tierSchema>;
export type ServedHouseholdPolicy = z.infer<typeof policySchema>;
export type ServedBillingCatalog = z.infer<typeof catalogSchema>;

export type ServedBillingCatalogRead =
  | { status: "served"; catalog: ServedBillingCatalog }
  | { status: "unconfigured" }
  | { status: "unreachable"; reason: string }
  | { status: "malformed"; reason: string };

/**
 * A ladder is only trustworthy when its tiers are contiguous from position 1
 * and only the last tier may be open-ended. Anything else is a configuration
 * fault and must not be rendered.
 */
/** Structural tier shape: the served (zod) tier and the canonical catalog tier both satisfy it. */
export type HouseholdTierShape = {
  readonly paidLearnerPositionFrom: number;
  readonly paidLearnerPositionTo: number | null;
  readonly percentageOff: number;
};

export function ladderIsWellFormed(tiers: readonly HouseholdTierShape[]): boolean {
  let expectedFrom = 1;
  for (let i = 0; i < tiers.length; i += 1) {
    const t = tiers[i];
    if (t.paidLearnerPositionFrom !== expectedFrom) return false;
    if (t.paidLearnerPositionTo === null) return i === tiers.length - 1;
    if (t.paidLearnerPositionTo < t.paidLearnerPositionFrom) return false;
    expectedFrom = t.paidLearnerPositionTo + 1;
  }
  return true;
}

export interface ReadOptions {
  /** Override the base URL (tests). `null` = explicitly unconfigured. */
  baseUrl?: string | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Bypass the in-process memo (tests). */
  noCache?: boolean;
}

const SUCCESS_TTL_MS = 60_000;
const FAILURE_TTL_MS = 15_000;

let memo: { key: string; at: number; ttl: number; value: ServedBillingCatalogRead } | null = null;

/** Test seam — clears the in-process memo. */
export function __resetServedBillingCatalogCacheForTests(): void {
  memo = null;
}

export async function readServedBillingCatalog(opts: ReadOptions = {}): Promise<ServedBillingCatalogRead> {
  const base = opts.baseUrl !== undefined ? opts.baseUrl : serviceBaseUrl("billing");
  if (!base) return { status: "unconfigured" };
  const key = `${base}/api/billing/plans`;
  const now = Date.now();
  if (!opts.noCache && memo && memo.key === key && now - memo.at < memo.ttl) return memo.value;

  const doFetch = opts.fetchImpl ?? fetch;
  let value: ServedBillingCatalogRead;
  try {
    const res = await doFetch(key, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 3_500),
      cache: "no-store",
    });
    if (!res.ok) {
      value = { status: "unreachable", reason: `HTTP ${res.status}` };
    } else {
      const parsed = catalogSchema.safeParse(await res.json());
      if (!parsed.success) {
        value = { status: "malformed", reason: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
      } else if (parsed.data.householdDiscountPolicy && !ladderIsWellFormed(parsed.data.householdDiscountPolicy.tiers)) {
        value = { status: "malformed", reason: "householdDiscountPolicy.tiers are not contiguous from position 1" };
      } else {
        value = { status: "served", catalog: parsed.data };
      }
    }
  } catch (err) {
    value = { status: "unreachable", reason: err instanceof Error ? err.message : String(err) };
  }
  if (value.status !== "served") {
    // Quiet-but-logged: the public page renders its deliberate degraded /
    // no-ladder state; nothing is fabricated and nothing throws.
    console.warn(`[public-catalog] billing catalog ${value.status}: ${"reason" in value ? value.reason : ""}`);
  }
  if (!opts.noCache) {
    memo = { key, at: now, ttl: value.status === "served" ? SUCCESS_TTL_MS : FAILURE_TTL_MS, value };
  }
  return value;
}
