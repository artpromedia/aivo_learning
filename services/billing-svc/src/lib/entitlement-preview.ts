/**
 * F7 — entitlement-effect preview (pure computation, no I/O).
 *
 * A school-deployment review (admin-svc) consults this BEFORE any paid or
 * destructive transition: it answers "what would this outcome do to the
 * tenant's entitlement" from the tenant's CURRENT entitlement rows
 * (`tenants.seat_limit`, the active `subscriptions` row, an
 * `enterprise_contracts` row when present, seat usage) — nothing is written,
 * and nothing here reads a learner: `learnersAffected` is a count.
 *
 * The digest is deterministic over (outcome, proposed, before, after) so
 * admin-svc can prove a review was decided on exactly this preview.
 */
import { createHash } from "node:crypto";
import { tenantSubscriptionStatusAt } from "@aivo/billing-entitlements";

export const F7_CONTRACT = "product-success/f7@1";
export const ENTITLEMENT_PREVIEW_SOURCE = { service: "billing-svc", contract: F7_CONTRACT } as const;

export const PREVIEW_OUTCOMES = ["expand", "revise", "extend", "pause", "end"] as const;
export type PreviewOutcome = (typeof PREVIEW_OUTCOMES)[number];

export const RETENTION_RULE =
  "learning records retained per existing retention policy; access ends, data is not deleted by this transition";

/**
 * C3: what the platform-admin plan change actually does. A tenant with a
 * Stripe subscription changes plan only after Stripe confirms the price swap
 * (409 provider_price_required when the target plan has no provider price,
 * enterprise included; 503 when Stripe is unconfigured or does not confirm);
 * a contract-billed tenant with no Stripe subscription changes its stored
 * plan and seat pool; no subscription row at all is a 404; O20 adds the 400
 * invalid_plan_id and the 409 store_billed_subscription refusals.
 */
export const PLAN_CHANGE_WARNING =
  "plan change is written only when it is confirmed: a Stripe-billed tenant moves only to a plan with a provider price (409 provider_price_required otherwise, enterprise included; 503 if Stripe does not confirm), an Apple or Google store-billed tenant is refused (409 store_billed_subscription), a contract-billed tenant changes its stored plan and seat pool, an unknown plan id is refused (400 invalid_plan_id), and a tenant with no subscription row is refused (404)";

const DAY_MS = 86_400_000;

export interface ProposedEntitlement {
  seatLimit?: number;
  extendDays?: number;
  planId?: string;
}

/** The current entitlement rows the preview is computed over (ids only, counts only). */
export interface EntitlementRows {
  tenant: {
    id: string;
    seatLimit: number | null;
    licensingTier: string | null;
    status: string | null;
  };
  /** The latest ACTIVE tenant-level subscription row, when one exists. */
  subscription: {
    id: string;
    plan: string | null;
    status: string | null;
    stripeStatus?: string | null;
    currentPeriodEnd: Date | string | null;
  } | null;
  /** The active enterprise contract for the tenant, when one exists. */
  contract: {
    id: string;
    seatLimit: number | null;
    status: string | null;
    endsAt: Date | string | null;
    graceEndsAt: Date | string | null;
  } | null;
  /** Seats in use (count only) and where the count came from. */
  seatsUsed: number;
  seatsUsedSource: string;
}

export interface EntitlementState {
  seatLimit: number | null;
  seatsUsed: number;
  periodEnd: string | null;
  status: string;
  planId: string | null;
}

export interface EntitlementPreview {
  tenantId: string;
  outcome: PreviewOutcome;
  proposed: ProposedEntitlement;
  before: EntitlementState;
  after: EntitlementState;
  /** Count only — never ids. */
  learnersAffected: number;
  accessLossAt: string | null;
  retentionRule: string;
  destructive: boolean;
  warnings: string[];
  digest: string;
  asOf: string;
}

const iso = (d: Date | string | null | undefined): string | null => {
  if (d == null) return null;
  const t = new Date(d).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

/** Stable JSON: keys sorted at every depth so the digest never depends on insertion order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function previewDigest(parts: {
  outcome: PreviewOutcome;
  proposed: ProposedEntitlement;
  before: EntitlementState;
  after: EntitlementState;
}): string {
  const hash = createHash("sha256")
    .update(canonicalJson({ outcome: parts.outcome, proposed: parts.proposed, before: parts.before, after: parts.after }))
    .digest("hex");
  return `sha256:${hash}`;
}

/** The entitlement as it stands at `now`. */
export function currentEntitlementState(rows: EntitlementRows, now: Date): { state: EntitlementState; warnings: string[] } {
  const warnings: string[] = [];
  const seatLimit = rows.tenant.seatLimit ?? rows.contract?.seatLimit ?? null;
  if (rows.tenant.seatLimit == null && rows.contract?.seatLimit != null) {
    warnings.push("tenants.seat_limit is unset; the seat limit shown comes from the enterprise contract");
  }
  let periodEnd = rows.subscription ? iso(rows.subscription.currentPeriodEnd) : null;
  if (!periodEnd && rows.contract) {
    periodEnd = iso(rows.contract.endsAt);
    if (periodEnd) warnings.push("no subscription period end; the period end shown is the enterprise contract end");
  }
  let status: string;
  if (rows.subscription) {
    status = tenantSubscriptionStatusAt(
      { status: rows.subscription.status, stripeStatus: rows.subscription.stripeStatus ?? null, currentPeriodEnd: rows.subscription.currentPeriodEnd },
      now,
    );
  } else if (rows.contract) {
    const end = rows.contract.endsAt ? new Date(rows.contract.endsAt).getTime() : NaN;
    status = Number.isFinite(end) && end < now.getTime() ? "expired" : String(rows.contract.status ?? "active").toLowerCase();
    warnings.push("no active subscription row; status derived from the enterprise contract");
  } else {
    status = "none";
    warnings.push("no subscription or enterprise contract found for this tenant");
  }
  if (rows.tenant.status && rows.tenant.status !== "active") {
    warnings.push(`tenant status is "${rows.tenant.status}"`);
  }
  return {
    state: {
      seatLimit,
      seatsUsed: rows.seatsUsed,
      periodEnd,
      status,
      planId: rows.subscription?.plan ?? null,
    },
    warnings,
  };
}

export interface ComputePreviewInput {
  rows: EntitlementRows;
  outcome: PreviewOutcome;
  proposed: ProposedEntitlement;
  now: Date;
}

/**
 * Pure: the entitlement before and after `outcome` with `proposed`, who is
 * affected (count), when access would be lost, and the destructive flag.
 */
export function computeEntitlementPreview(input: ComputePreviewInput): EntitlementPreview {
  const { rows, outcome, now } = input;
  const proposed: ProposedEntitlement = {};
  if (input.proposed.seatLimit !== undefined) proposed.seatLimit = input.proposed.seatLimit;
  if (input.proposed.extendDays !== undefined) proposed.extendDays = input.proposed.extendDays;
  if (input.proposed.planId !== undefined) proposed.planId = input.proposed.planId;

  const { state: before, warnings } = currentEntitlementState(rows, now);
  const after: EntitlementState = { ...before };
  let learnersAffected = 0;
  let accessLossAt: string | null = null;
  let destructive = false;

  const applySeatLimit = () => {
    if (proposed.seatLimit === undefined) return;
    after.seatLimit = proposed.seatLimit;
    if (before.seatLimit != null && proposed.seatLimit === before.seatLimit) {
      warnings.push("proposed seat limit equals the current seat limit");
    }
    if (proposed.seatLimit < before.seatsUsed) {
      destructive = true;
      learnersAffected = Math.max(learnersAffected, before.seatsUsed - proposed.seatLimit);
      accessLossAt = accessLossAt ?? now.toISOString();
      warnings.push(`seat limit ${proposed.seatLimit} is below the ${before.seatsUsed} seats in use; ${before.seatsUsed - proposed.seatLimit} learner seat(s) would lose access`);
    }
  };
  const applyExtend = () => {
    if (proposed.extendDays === undefined) return;
    const base = before.periodEnd ? new Date(before.periodEnd) : null;
    if (!base || base.getTime() < now.getTime()) {
      warnings.push(base ? "current period already ended; the extension starts from now" : "no current period end; the extension starts from now");
    }
    const from = base && base.getTime() >= now.getTime() ? base : now;
    after.periodEnd = new Date(from.getTime() + proposed.extendDays * DAY_MS).toISOString();
    if (before.status === "expired" || before.status === "none") after.status = "active";
  };
  const applyPlan = () => {
    if (proposed.planId === undefined) return;
    after.planId = proposed.planId;
    if (proposed.planId !== before.planId) {
      // Mirrors POST /api/billing/:tenantId/plan/change (routes/seats.ts),
      // which fails closed and writes nothing unless the change is confirmed.
      warnings.push(PLAN_CHANGE_WARNING);
    }
  };

  switch (outcome) {
    case "expand": {
      if (proposed.seatLimit === undefined) warnings.push("expand without a proposed seat limit leaves seats unchanged");
      else if (before.seatLimit != null && proposed.seatLimit <= before.seatLimit) {
        warnings.push("expand proposes a seat limit that is not above the current one");
      }
      applySeatLimit();
      applyExtend();
      applyPlan();
      break;
    }
    case "revise": {
      if (proposed.seatLimit === undefined && proposed.extendDays === undefined && proposed.planId === undefined) {
        warnings.push("revise without a proposal changes nothing");
      }
      applySeatLimit();
      applyExtend();
      applyPlan();
      break;
    }
    case "extend": {
      if (proposed.extendDays === undefined) warnings.push("extend without extendDays leaves the period end unchanged");
      applyExtend();
      applySeatLimit();
      applyPlan();
      break;
    }
    case "pause": {
      destructive = true;
      after.status = "paused";
      learnersAffected = before.seatsUsed;
      accessLossAt = now.toISOString();
      warnings.push("pause suspends access for every provisioned learner seat until resumed; the period end is unchanged");
      break;
    }
    case "end": {
      destructive = true;
      after.status = "ended";
      after.periodEnd = now.toISOString();
      learnersAffected = before.seatsUsed;
      accessLossAt = now.toISOString();
      break;
    }
  }

  const digest = previewDigest({ outcome, proposed, before, after });
  return {
    tenantId: rows.tenant.id,
    outcome,
    proposed,
    before,
    after,
    learnersAffected,
    accessLossAt,
    retentionRule: RETENTION_RULE,
    destructive,
    warnings,
    digest,
    asOf: now.toISOString(),
  };
}

export interface FieldIssue {
  field: string;
  message: string;
}

/** Validate a preview request body; returns the normalized input or field issues. */
export function validatePreviewBody(body: unknown): { fields: FieldIssue[]; outcome?: PreviewOutcome; proposed: ProposedEntitlement } {
  const fields: FieldIssue[] = [];
  const b = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  let outcome: PreviewOutcome | undefined;
  if (!PREVIEW_OUTCOMES.includes(b.outcome as PreviewOutcome)) {
    fields.push({ field: "outcome", message: `must be one of ${PREVIEW_OUTCOMES.join(", ")}` });
  } else outcome = b.outcome as PreviewOutcome;
  const proposed: ProposedEntitlement = {};
  const raw = b.proposed ?? b.proposedEntitlement;
  if (raw !== undefined) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      fields.push({ field: "proposed", message: "must be an object { seatLimit?, extendDays?, planId? }" });
    } else {
      const p = raw as Record<string, unknown>;
      if (p.seatLimit !== undefined) {
        if (!Number.isInteger(p.seatLimit) || (p.seatLimit as number) < 0) fields.push({ field: "proposed.seatLimit", message: "must be an integer ≥ 0" });
        else proposed.seatLimit = p.seatLimit as number;
      }
      if (p.extendDays !== undefined) {
        if (!Number.isInteger(p.extendDays) || (p.extendDays as number) < 1 || (p.extendDays as number) > 3650) {
          fields.push({ field: "proposed.extendDays", message: "must be an integer between 1 and 3650" });
        } else proposed.extendDays = p.extendDays as number;
      }
      if (p.planId !== undefined) {
        if (typeof p.planId !== "string" || !/^[a-z0-9_-]{1,100}$/i.test(p.planId)) fields.push({ field: "proposed.planId", message: "must be a plan slug" });
        else proposed.planId = p.planId;
      }
    }
  }
  return { fields, outcome, proposed };
}
