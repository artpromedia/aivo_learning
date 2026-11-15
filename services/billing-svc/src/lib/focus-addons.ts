/**
 * AIVO Focus add-on subscription domain — the ONE place all three purchase
 * rails (Stripe webhooks, Apple ASN/verify, Google Play verify/RTDN)
 * converge their per-learner ADD-ON state.
 *
 * Add-ons are NOT plans. Nothing in this module reads or writes
 * `subscriptions` / `learner_plan_assignments`: purchasing Focus never
 * changes the base plan, tutors, subjects, weekly minutes, collaboration
 * seats, or learner creation — and cancelling either side never cancels the
 * other.
 *
 * Invariants enforced here:
 *   - one LIVE row per (tenant, learner, add-on) across ALL rails
 *     (`loadLiveFocusAddonRow` + the partial-unique DB index backstop);
 *   - per-rail replay protection (unique provider identity columns);
 *   - out-of-order rail events never regress newer state (per-rail
 *     last-event guards, exactly like the `subscriptions` table);
 *   - grace / billing_retry KEEP the entitlement granted; pending /
 *     on_hold / paused NEVER grant (and pending never enables enforcement
 *     claims);
 *   - every real state change appends a `focus_addon_events` row
 *     (focus.addon.activated / deactivated / lifecycle_changed) — the
 *     publication seam the web BFF projector polls via
 *     GET /api/internal/focus-addons/events.
 *
 * The resolver (`resolveLearnerFocusAddon`) grants from the CONSUMER row or
 * an EXPLICIT enterprise-contract inclusion (entitlement_type='addon').
 * Aivo Pad inclusion (`device_included`) is device-scoped and resolved by
 * the web device domain — it is never a row here and never fabricated.
 */

import { desc, eq } from "drizzle-orm";
import {
  focusAddonSubscriptions,
  focusAddonEvents,
  enterpriseContracts,
  enterpriseContractEntitlements,
  enterpriseSeatAssignments,
  learnerPlanAssignments,
} from "@aivo/db";
import {
  ADDON_CATALOG,
  ADDON_CATALOG_VERSION,
  isAddOnId,
  type AddOnId,
  type PurchaseOrigin,
} from "@aivo/billing-entitlements";
import {
  ADDON_GRANTING_STATUSES,
  FOCUS_DOMAIN_EVENTS,
  FOCUS_ENTITLEMENT_DENIED,
  isAddOnSubscriptionStatus,
  type AddOnSubscriptionStatus,
  type FocusEntitlementResolution,
} from "@aivo/focus-contract";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "./audit.js";
import { focusAddonLifecycleChanges } from "./metrics.js";

const log = createLogger("billing-svc.focus-addons");

/** Statuses that HOLD the one-live-row slot (mirror of the partial index). */
export const ADDON_LIVE_STATUSES: readonly AddOnSubscriptionStatus[] = [
  "pending",
  "active",
  "grace",
  "billing_retry",
  "on_hold",
  "paused",
];

export function isLiveAddOnStatus(status: string | null | undefined): boolean {
  return (
    typeof status === "string" &&
    isAddOnSubscriptionStatus(status) &&
    (ADDON_LIVE_STATUSES as readonly string[]).includes(status)
  );
}

/** Grace/billing_retry keep Focus ON; pending/hold/paused never grant. */
export function isGrantingAddOnStatus(status: string | null | undefined): boolean {
  return (
    typeof status === "string" &&
    isAddOnSubscriptionStatus(status) &&
    (ADDON_GRANTING_STATUSES as readonly string[]).includes(status)
  );
}

/** Typed error code the clients render as "managed on <origin>". */
export const ADDON_ALREADY_ACTIVE_OTHER_ORIGIN = "ADDON_ALREADY_ACTIVE_OTHER_ORIGIN";

/**
 * The LIVE add-on row for (tenant, learner, add-on) — at most one exists
 * (partial-unique index). Statuses are filtered in JS so callers can also
 * see the newest terminal row when no live one exists.
 */
export async function loadLiveFocusAddonRow(
  db: any,
  tenantId: string,
  learnerId: string,
  addOnId: AddOnId,
): Promise<any | null> {
  const rows = await db
    .select()
    .from(focusAddonSubscriptions)
    .where(eq(focusAddonSubscriptions.learnerId, learnerId))
    .orderBy(desc(focusAddonSubscriptions.updatedAt));
  for (const row of rows) {
    if (row.tenantId !== tenantId) continue;
    if (row.addOnId !== addOnId) continue;
    if (isLiveAddOnStatus(row.status)) return row;
  }
  return null;
}

/** Newest row (any status) for (tenant, learner, add-on) — display fallback. */
export async function loadLatestFocusAddonRow(
  db: any,
  tenantId: string,
  learnerId: string,
  addOnId: AddOnId,
): Promise<any | null> {
  const rows = await db
    .select()
    .from(focusAddonSubscriptions)
    .where(eq(focusAddonSubscriptions.learnerId, learnerId))
    .orderBy(desc(focusAddonSubscriptions.updatedAt));
  for (const row of rows) {
    if (row.tenantId === tenantId && row.addOnId === addOnId) return row;
  }
  return null;
}

export type FocusAddonIdentityColumn =
  | "stripeSubscriptionId"
  | "appleOriginalTransactionId"
  | "googlePurchaseToken";

const IDENTITY_COLUMN = {
  stripeSubscriptionId: focusAddonSubscriptions.stripeSubscriptionId,
  appleOriginalTransactionId: focusAddonSubscriptions.appleOriginalTransactionId,
  googlePurchaseToken: focusAddonSubscriptions.googlePurchaseToken,
} as const;

/** Load the row bound to a provider identity (replay/attribution lookup). */
export async function loadFocusAddonRowByIdentity(
  db: any,
  column: FocusAddonIdentityColumn,
  value: string,
): Promise<any | null> {
  const rows = await db
    .select()
    .from(focusAddonSubscriptions)
    .where(eq(IDENTITY_COLUMN[column], value))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * The last Stripe invoice outcome applied to an add-on row, kept in the
 * row's `metadata` under this key. Add-on invoices have no invoice mirror
 * (they never become `invoices` rows), so the plan path's "a paid invoice
 * stays paid" guard cannot reach them; this record is what orders them.
 */
export const ADDON_LAST_INVOICE_EVENT_KEY = "lastStripeInvoiceEvent";

export interface AddonInvoiceEventRecord {
  /** Stripe `event.created` of the applied invoice event (ISO). */
  at: string;
  outcome: "paid" | "payment_failed";
  invoiceId: string;
}

export function readAddonLastInvoiceEvent(row: any): AddonInvoiceEventRecord | null {
  const raw = row?.metadata?.[ADDON_LAST_INVOICE_EVENT_KEY];
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.at !== "string" || Number.isNaN(Date.parse(raw.at))) return null;
  if (raw.outcome !== "paid" && raw.outcome !== "payment_failed") return null;
  return { at: raw.at, outcome: raw.outcome, invoiceId: String(raw.invoiceId ?? "") };
}

function timeOf(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" || typeof value === "number") {
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

/**
 * O38: is this add-on invoice transition older than what the row already
 * reflects? Times are Stripe's `event.created`, never the receiver's clock.
 *
 *   - older than the row's last applied Stripe event (subscription or
 *     invoice) → stale;
 *   - a failure for an invoice the row last saw PAID → stale (Stripe never
 *     moves an invoice out of `paid`, so the failure is the earlier attempt);
 *   - a failure in the SAME second as the last applied payment → stale
 *     (`event.created` has one-second resolution; the payment settles the
 *     tie, as the plan invoice mirror's paid-row guard does);
 *   - a payment in the same second as a failure is applied.
 *
 * Pure, so the webhook and the unit test read the same rule.
 */
export function addonInvoiceTransitionIsStale(
  row: any,
  incoming: { outcome: "paid" | "payment_failed"; invoiceId: string; eventTime: Date },
): boolean {
  const t = incoming.eventTime.getTime();
  const lastStripe = timeOf(row?.lastStripeEventAt);
  if (lastStripe !== null && t < lastStripe) return true;
  const last = readAddonLastInvoiceEvent(row);
  if (!last) return false;
  const lastAt = Date.parse(last.at);
  if (t < lastAt) return true;
  if (incoming.outcome === "payment_failed" && last.outcome === "paid") {
    if (last.invoiceId && last.invoiceId === incoming.invoiceId) return true;
    if (t === lastAt) return true;
  }
  return false;
}

/** Record the invoice outcome just applied (or confirmed) on the add-on row. */
export async function recordAddonInvoiceEvent(
  db: any,
  rowId: string,
  record: AddonInvoiceEventRecord,
): Promise<void> {
  // Re-read so a metadata write made by the apply step is not lost.
  const rows = await db
    .select()
    .from(focusAddonSubscriptions)
    .where(eq(focusAddonSubscriptions.id, rowId))
    .limit(1);
  const current = rows[0]?.metadata;
  const metadata = {
    ...(current && typeof current === "object" ? current : {}),
    [ADDON_LAST_INVOICE_EVENT_KEY]: record,
  };
  await db
    .update(focusAddonSubscriptions)
    .set({ metadata })
    .where(eq(focusAddonSubscriptions.id, rowId));
}

const RAIL_GUARD_COLUMN: Record<PurchaseOrigin, string> = {
  stripe: "lastStripeEventAt",
  apple: "lastAppleSignedDate",
  google: "lastGoogleEventTime",
};

export interface FocusAddonApplyInput {
  tenantId: string;
  learnerId: string;
  accountOwnerId?: string | null;
  addOnId: AddOnId;
  provider: PurchaseOrigin;
  status: AddOnSubscriptionStatus;
  /** Provider identity for this rail (required — the replay key). */
  identity: { column: FocusAddonIdentityColumn; value: string };
  productId?: string | null;
  externalCustomerId?: string | null;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  cancelAtPeriodEnd?: boolean;
  graceExpiresAt?: Date | null;
  pendingPurchase?: boolean;
  linkedReplacementTransactionId?: string | null;
  /** Rail event time for the out-of-order guard (event.created / signedDate
   *  / eventTimeMillis). Older events never regress newer state. */
  eventTime: Date;
  /** Google only: acknowledgement bookkeeping for the ack-retry job. */
  ackState?: "pending" | "acknowledged" | "not_required" | null;
  /** Extra payload carried onto the lifecycle event row. */
  eventPayload?: Record<string, unknown>;
}

export interface FocusAddonApplyResult {
  applied: boolean;
  row: any | null;
  previousStatus: AddOnSubscriptionStatus | null;
  grantedNow: boolean;
}

/**
 * Converge one rail event onto the canonical add-on row (insert or update,
 * keyed by the provider identity). Idempotent and out-of-order safe. Every
 * REAL change appends lifecycle event rows; re-applying the same state
 * appends nothing.
 */
export async function applyFocusAddonState(
  db: any,
  input: FocusAddonApplyInput,
): Promise<FocusAddonApplyResult> {
  const existing = await loadFocusAddonRowByIdentity(
    db,
    input.identity.column,
    input.identity.value,
  );
  const guardKey = RAIL_GUARD_COLUMN[input.provider];
  const grantedNow = isGrantingAddOnStatus(input.status);
  const terminal = !isLiveAddOnStatus(input.status);

  const values: Record<string, unknown> = {
    status: input.status,
    productId: input.productId ?? existing?.productId ?? null,
    currentPeriodStart: input.currentPeriodStart ?? existing?.currentPeriodStart ?? null,
    currentPeriodEnd: input.currentPeriodEnd ?? existing?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: Boolean(input.cancelAtPeriodEnd),
    graceExpiresAt: input.status === "grace" ? (input.graceExpiresAt ?? null) : null,
    pendingPurchase: Boolean(input.pendingPurchase),
    [guardKey]: input.eventTime,
    updatedAt: new Date(),
  };
  if (input.externalCustomerId) values.externalCustomerId = input.externalCustomerId;
  if (input.linkedReplacementTransactionId) {
    values.linkedReplacementTransactionId = input.linkedReplacementTransactionId;
  }
  if (input.ackState !== undefined) values.ackState = input.ackState;
  if (input.status === "canceled" || input.status === "expired") {
    values.canceledAt = existing?.canceledAt ?? input.eventTime;
  }
  if (input.status === "revoked" || input.status === "refunded") {
    values.revokedAt = existing?.revokedAt ?? input.eventTime;
    values.canceledAt = existing?.canceledAt ?? input.eventTime;
  }

  if (existing) {
    // Out-of-order guard: skip if this rail event is older than the last
    // one already applied (redelivery storms, notification races).
    const prevEventAt = existing[guardKey] as Date | null;
    if (prevEventAt && input.eventTime.getTime() < prevEventAt.getTime()) {
      log.info("focus addon apply: ignoring stale rail event", {
        provider: input.provider,
        eventTime: input.eventTime.toISOString(),
        prevEventAt: prevEventAt.toISOString(),
      });
      return { applied: false, row: existing, previousStatus: existing.status, grantedNow };
    }
    const previousStatus = existing.status as AddOnSubscriptionStatus;
    const previousGranted = isGrantingAddOnStatus(previousStatus);
    const previousCancelFlag = Boolean(existing.cancelAtPeriodEnd);
    const previousPeriodEnd =
      existing.currentPeriodEnd instanceof Date ? existing.currentPeriodEnd.getTime() : null;
    await db
      .update(focusAddonSubscriptions)
      .set(values)
      .where(eq(focusAddonSubscriptions.id, existing.id));
    const row = { ...existing, ...values };
    const nextPeriodEnd =
      values.currentPeriodEnd instanceof Date ? values.currentPeriodEnd.getTime() : null;
    const changed =
      previousStatus !== input.status ||
      previousCancelFlag !== Boolean(input.cancelAtPeriodEnd) ||
      previousPeriodEnd !== nextPeriodEnd;
    if (changed) {
      await appendFocusAddonLifecycleEvents(db, row, {
        previousGranted,
        grantedNow,
        previousStatus,
        payload: input.eventPayload,
      });
    }
    return { applied: true, row, previousStatus, grantedNow };
  }

  // New row. A terminal state for a subscription we have never seen grants
  // nothing and needs no slot — record it for audit completeness anyway so
  // reconciliation can see the store's claim (it never holds the live slot).
  const insertValues = {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    accountOwnerId: input.accountOwnerId ?? null,
    addOnId: input.addOnId,
    provider: input.provider,
    catalogVersion: ADDON_CATALOG_VERSION,
    [input.identity.column]: input.identity.value,
    ...values,
  };
  const inserted = await db
    .insert(focusAddonSubscriptions)
    .values(insertValues)
    .returning({ id: focusAddonSubscriptions.id });
  const row = { id: inserted[0]?.id, ...insertValues };
  if (!terminal || grantedNow) {
    await appendFocusAddonLifecycleEvents(db, row, {
      previousGranted: false,
      grantedNow,
      previousStatus: null,
      payload: input.eventPayload,
    });
  }
  return { applied: true, row, previousStatus: null, grantedNow };
}

/**
 * Append the lifecycle event rows for one real state change:
 * lifecycle_changed always; activated/deactivated on grant flips.
 */
async function appendFocusAddonLifecycleEvents(
  db: any,
  row: any,
  args: {
    previousGranted: boolean;
    grantedNow: boolean;
    previousStatus: AddOnSubscriptionStatus | null;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  const base = {
    subscriptionId: row.id ?? null,
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    addOnId: row.addOnId,
    provider: row.provider ?? null,
    status: row.status,
    granted: args.grantedNow,
    payload: {
      previousStatus: args.previousStatus,
      cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
      currentPeriodEnd:
        row.currentPeriodEnd instanceof Date ? row.currentPeriodEnd.toISOString() : null,
      graceExpiresAt:
        row.graceExpiresAt instanceof Date ? row.graceExpiresAt.toISOString() : null,
      catalogVersion: row.catalogVersion ?? ADDON_CATALOG_VERSION,
      ...(args.payload ?? {}),
    },
  };
  await db
    .insert(focusAddonEvents)
    .values({ ...base, eventType: FOCUS_DOMAIN_EVENTS.addonLifecycleChanged });
  focusAddonLifecycleChanges.increment(1, { event: "lifecycle_changed" });
  if (!args.previousGranted && args.grantedNow) {
    await db
      .insert(focusAddonEvents)
      .values({ ...base, eventType: FOCUS_DOMAIN_EVENTS.addonActivated });
    focusAddonLifecycleChanges.increment(1, { event: "activated" });
  } else if (args.previousGranted && !args.grantedNow) {
    await db
      .insert(focusAddonEvents)
      .values({ ...base, eventType: FOCUS_DOMAIN_EVENTS.addonDeactivated });
    focusAddonLifecycleChanges.increment(1, { event: "deactivated" });
  }
}

/* --------------------------- status mapping ------------------------------- */

/** Stripe subscription.status → AddOnSubscriptionStatus. */
export function addOnStatusFromStripe(stripeStatus: string): AddOnSubscriptionStatus {
  switch ((stripeStatus || "").toLowerCase()) {
    case "active":
    case "trialing": // no trial exists for Focus; treat defensively as active
      return "active";
    case "past_due":
    case "unpaid":
      // Stripe dunning — the access-keeping retry window (never punish the
      // learner for a billing hiccup).
      return "billing_retry";
    case "paused":
      return "paused";
    case "canceled":
    case "incomplete_expired":
      return "expired";
    case "incomplete":
      return "pending";
    default:
      return "expired"; // unknown never invents access
  }
}

/**
 * Apple App Store Server Notification → AddOnSubscriptionStatus (+ grace
 * window). Returns null for types that carry no add-on state change.
 */
export function addOnStatusFromAppleNotification(
  notificationType: string,
  subtype: string | null,
  expiresAt: Date | null,
  now: Date = new Date(),
): AddOnSubscriptionStatus | null {
  switch (notificationType) {
    case "SUBSCRIBED":
    case "DID_RENEW":
    case "OFFER_REDEEMED":
      return "active";
    case "DID_FAIL_TO_RENEW":
      // Grace (subtype GRACE_PERIOD) and billing retry both KEEP access.
      return subtype === "GRACE_PERIOD" ? "grace" : "billing_retry";
    case "DID_CHANGE_RENEWAL_STATUS":
    case "DID_CHANGE_RENEWAL_PREF":
      // Renewal-preference changes don't end the current period.
      return expiresAt && expiresAt.getTime() < now.getTime() ? "expired" : "active";
    case "EXPIRED":
    case "GRACE_PERIOD_EXPIRED":
      return "expired";
    case "REFUND":
      return "refunded";
    case "REVOKE":
      return "revoked";
    default:
      return null;
  }
}

/**
 * Google Play subscriptionsv2 state → AddOnSubscriptionStatus. RTDN
 * REVOKED/VOIDED apply terminal overrides at the call site (the Play API
 * reports those as plain EXPIRED).
 */
export function addOnStatusFromGoogleState(
  subscriptionState: string | null | undefined,
  expiresAt: Date | null,
  now: Date = new Date(),
): AddOnSubscriptionStatus {
  switch (String(subscriptionState ?? "")) {
    case "SUBSCRIPTION_STATE_ACTIVE":
      return "active";
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
      return "grace";
    case "SUBSCRIPTION_STATE_ON_HOLD":
      return "on_hold";
    case "SUBSCRIPTION_STATE_PAUSED":
      return "paused";
    case "SUBSCRIPTION_STATE_CANCELED":
      // Auto-renew off: access continues to period end (cancelAtPeriodEnd
      // flag), then expires.
      return expiresAt && expiresAt.getTime() > now.getTime() ? "active" : "expired";
    case "SUBSCRIPTION_STATE_EXPIRED":
      return "expired";
    case "SUBSCRIPTION_STATE_PENDING":
      return "pending";
    default:
      return "expired"; // unknown never invents access
  }
}

/* ------------------------------ resolver ---------------------------------- */

/** Enterprise-contract statuses that keep the contract's grants live. */
const CONTRACT_LIVE_STATUSES = new Set(["active", "grace", "pilot"]);

/**
 * Explicit enterprise-contract Focus inclusion for a learner. The learner
 * must hold an ACTIVE seat on a live contract (enterprise_seat_assignments,
 * or a live enterprise learner_plan_assignments row naming the contract)
 * AND the contract must carry an entitlement_type='addon' row for the
 * add-on. plan=enterprise alone NEVER grants — inclusion is contract-
 * provisioned, never inferred.
 */
export async function resolveContractFocusInclusion(
  db: any,
  tenantId: string,
  learnerId: string,
  addOnId: AddOnId,
): Promise<{ contractId: string; validUntil: number | null } | null> {
  const contractIds = new Set<string>();

  const seatRows = await db
    .select()
    .from(enterpriseSeatAssignments)
    .where(eq(enterpriseSeatAssignments.learnerId, learnerId));
  for (const seat of seatRows) {
    if (seat.status === "active" && seat.contractId) contractIds.add(seat.contractId);
  }

  const assignmentRows = await db
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, learnerId))
    .orderBy(desc(learnerPlanAssignments.createdAt));
  for (const a of assignmentRows) {
    if (
      a.enterpriseContractId &&
      ["active", "trialing", "grace", "past_due"].includes(String(a.status))
    ) {
      contractIds.add(a.enterpriseContractId);
    }
  }
  if (contractIds.size === 0) return null;

  for (const contractId of contractIds) {
    const [contract] = await db
      .select()
      .from(enterpriseContracts)
      .where(eq(enterpriseContracts.id, contractId))
      .limit(1);
    if (!contract) continue;
    if (contract.tenantId !== tenantId) continue;
    if (!CONTRACT_LIVE_STATUSES.has(String(contract.status))) continue;
    const entitlementRows = await db
      .select()
      .from(enterpriseContractEntitlements)
      .where(eq(enterpriseContractEntitlements.contractId, contractId));
    const included = entitlementRows.some(
      (e: any) => e.entitlementType === "addon" && e.addOnId === addOnId,
    );
    if (!included) continue;
    const ends =
      contract.graceEndsAt instanceof Date
        ? contract.graceEndsAt
        : contract.endsAt instanceof Date
          ? contract.endsAt
          : null;
    return { contractId, validUntil: ends ? ends.getTime() : null };
  }
  return null;
}

export interface FocusAddonResolverExtras {
  /** Rail that owns the live row (manage-by-origin routing), or null. */
  manageOrigin: PurchaseOrigin | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  graceExpiresAt: string | null;
  pendingPurchase: boolean;
  catalogVersion: string;
}

/**
 * Resolve a learner's Focus entitlement from the CONSUMER row and the
 * enterprise contract. `device_included` (Aivo Pad) is resolved by the web
 * device domain on top of this — never here, never a fabricated row.
 * Fail-closed: anything unresolved is the DENIED shape.
 */
export async function resolveLearnerFocusAddon(
  db: any,
  tenantId: string,
  learnerId: string,
  addOnId: AddOnId = "focus",
): Promise<{ resolution: FocusEntitlementResolution; extras: FocusAddonResolverExtras }> {
  if (!isAddOnId(addOnId) || !ADDON_CATALOG[addOnId].active) {
    return {
      resolution: FOCUS_ENTITLEMENT_DENIED,
      extras: {
        manageOrigin: null,
        cancelAtPeriodEnd: false,
        currentPeriodEnd: null,
        graceExpiresAt: null,
        pendingPurchase: false,
        catalogVersion: ADDON_CATALOG_VERSION,
      },
    };
  }

  const live = await loadLiveFocusAddonRow(db, tenantId, learnerId, addOnId);
  if (live && isGrantingAddOnStatus(live.status)) {
    const status = live.status as AddOnSubscriptionStatus;
    const graceEnd = live.graceExpiresAt instanceof Date ? live.graceExpiresAt : null;
    const periodEnd = live.currentPeriodEnd instanceof Date ? live.currentPeriodEnd : null;
    const validUntil = (graceEnd ?? periodEnd)?.getTime() ?? null;
    return {
      resolution: {
        granted: true,
        decision: status === "active" ? "consumer_active" : "consumer_grace",
        source: live.provider as PurchaseOrigin,
        status,
        validUntil,
        reconciliationDelayed: false,
      },
      extras: {
        manageOrigin: live.provider as PurchaseOrigin,
        cancelAtPeriodEnd: Boolean(live.cancelAtPeriodEnd),
        currentPeriodEnd: periodEnd?.toISOString() ?? null,
        graceExpiresAt: graceEnd?.toISOString() ?? null,
        pendingPurchase: false,
        catalogVersion: live.catalogVersion ?? ADDON_CATALOG_VERSION,
      },
    };
  }

  // Enterprise inclusion — explicit contract provisioning only.
  const contract = await resolveContractFocusInclusion(db, tenantId, learnerId, addOnId);
  if (contract) {
    return {
      resolution: {
        granted: true,
        decision: "enterprise_contract",
        source: "contract",
        status: null,
        validUntil: contract.validUntil,
        reconciliationDelayed: false,
      },
      extras: {
        manageOrigin: null,
        cancelAtPeriodEnd: false,
        currentPeriodEnd: null,
        graceExpiresAt: null,
        pendingPurchase: false,
        catalogVersion: ADDON_CATALOG_VERSION,
      },
    };
  }

  // A live-but-not-granting row (pending / on_hold / paused): the slot is
  // held, the entitlement is NOT granted, and pending never enables
  // enforcement claims. Surface honestly for the display layer.
  if (live) {
    return {
      resolution: {
        ...FOCUS_ENTITLEMENT_DENIED,
        status: live.status as AddOnSubscriptionStatus,
        reconciliationDelayed: live.status === "pending",
      },
      extras: {
        manageOrigin: live.provider as PurchaseOrigin,
        cancelAtPeriodEnd: Boolean(live.cancelAtPeriodEnd),
        currentPeriodEnd:
          live.currentPeriodEnd instanceof Date ? live.currentPeriodEnd.toISOString() : null,
        graceExpiresAt: null,
        pendingPurchase: Boolean(live.pendingPurchase) || live.status === "pending",
        catalogVersion: live.catalogVersion ?? ADDON_CATALOG_VERSION,
      },
    };
  }

  return {
    resolution: FOCUS_ENTITLEMENT_DENIED,
    extras: {
      manageOrigin: null,
      cancelAtPeriodEnd: false,
      currentPeriodEnd: null,
      graceExpiresAt: null,
      pendingPurchase: false,
      catalogVersion: ADDON_CATALOG_VERSION,
    },
  };
}

/* ------------------------ cross-rail purchase guard ------------------------ */

export interface CrossRailAddonConflict {
  code: typeof ADDON_ALREADY_ACTIVE_OTHER_ORIGIN;
  managedOn: PurchaseOrigin;
  status: AddOnSubscriptionStatus;
}

/**
 * Purchasing/verifying on rail B while a LIVE row exists on rail A is
 * refused ("managed on <origin>"). Same-origin re-verify/restore is NOT a
 * conflict — it re-links idempotently.
 */
export async function findCrossRailAddonConflict(
  db: any,
  tenantId: string,
  learnerId: string,
  addOnId: AddOnId,
  purchasingOn: PurchaseOrigin,
): Promise<CrossRailAddonConflict | null> {
  const live = await loadLiveFocusAddonRow(db, tenantId, learnerId, addOnId);
  if (!live) return null;
  if (live.provider === purchasingOn) return null;
  return {
    code: ADDON_ALREADY_ACTIVE_OTHER_ORIGIN,
    managedOn: live.provider as PurchaseOrigin,
    status: live.status as AddOnSubscriptionStatus,
  };
}

/** Human copy for the 409 body ("managed on <origin>"). */
export function crossRailConflictMessage(managedOn: PurchaseOrigin): string {
  const label =
    managedOn === "apple" ? "the App Store" : managedOn === "google" ? "Google Play" : "the web";
  return `AIVO Focus for this learner is already managed on ${label}. Manage or cancel it there before purchasing here.`;
}

/* ------------------------------ audit sugar -------------------------------- */

export async function recordFocusAddonAudit(
  db: any,
  args: {
    eventType:
      | "billing.focus.checkout_created"
      | "billing.focus.addon_verified"
      | "billing.focus.addon_restored"
      | "billing.focus.notification_applied"
      | "billing.focus.addon_revoked"
      | "billing.focus.cancel_scheduled"
      | "billing.focus.resumed"
      | "billing.focus.cross_origin_blocked"
      | "billing.focus.replay_blocked"
      | "billing.focus.acknowledged"
      | "billing.focus.contract_entitlement_provisioned"
      | "billing.focus.contract_entitlement_removed"
      | "billing.focus.portal_opened";
    tenantId?: string | null;
    userId?: string | null;
    resourceId?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await emitBillingAudit(db, log, args);
}
