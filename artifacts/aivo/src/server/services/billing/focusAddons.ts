/**
 * focus.addon.activated / focus.addon.deactivated / focus.addon.lifecycle_changed —
 * the AIVO Focus add-on entitlement chain (clone of the tutorAddons pattern).
 *
 * A Focus add-on subscription becomes real ONLY at a rail event (Stripe
 * webhook via the BFF seam, Apple ASN / Play RTDN / contract provisioning via
 * billing-svc). The webhook seam announces the lifecycle on the spine; the
 * durable, idempotent consumer below ("focus-addon-provisioner") upserts the
 * focus_addon_entitlements PROJECTION the device-side resolver reads.
 *
 * Invariants enforced here:
 *  - Upsert keyed on the unique (tenant, learner, add-on) index → redelivery
 *    is a no-op, never a duplicate entitlement.
 *  - ONE active paid rail per learner: an activation from a DIFFERENT origin
 *    while a granting row exists is refused (audited Blocked) — the purchase
 *    surfaces block it first with "managed on <origin>"; this is the durable
 *    backstop.
 *  - Focus lifecycle NEVER touches base-plan rows (learner_plan_assignments)
 *    and vice versa — cancelling Focus cannot cancel Pro/Premium.
 *  - Payloads carry opaque refs only; nothing here logs receipts or tokens.
 */
import { and, eq } from "drizzle-orm";
import { isAddOnSubscriptionStatus, ADDON_GRANTING_STATUSES, type AddOnSubscriptionStatus } from "@aivo/focus-contract";
import { ADDON_CATALOG_VERSION } from "@aivo/billing-entitlements";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type FocusAddonLifecyclePayload, type AivoEvent } from "../../events/types";

const CONSUMER_ID = "focus-addon-provisioner";

/* ---------------------------------------------------------------------------------------------- *
 * Focus add-on plan descriptor — the honest seam between checkout/webhook and this chain.
 * Mirrors the tutor-addon descriptor: the entitlement target rides the payment_intent's `plan`
 * column so the webhook reconciler can recover the learner without guessing.
 *
 *   plan = "focus-addon|<learnerId>"
 * ---------------------------------------------------------------------------------------------- */
const FOCUS_ADDON_PLAN_PREFIX = "focus-addon";

export function encodeFocusAddonPlan(learnerId: string): string {
  return `${FOCUS_ADDON_PLAN_PREFIX}|${learnerId}`;
}

export function decodeFocusAddonPlan(plan: string): { learnerId: string } | null {
  if (!plan.startsWith(`${FOCUS_ADDON_PLAN_PREFIX}|`)) return null;
  const [, learnerId] = plan.split("|");
  return learnerId ? { learnerId } : null;
}

export interface FocusAddonLifecycleInput {
  tenantId: string;
  learnerId: string;
  status: AddOnSubscriptionStatus;
  /** stripe | apple | google | contract. */
  origin: string;
  /** Rail-unique subscription reference (Stripe subscription/session id, Apple
   *  originalTransactionId, Google purchaseToken digest, contract ref). */
  externalRef: string;
  currentPeriodEnd?: string | null;
  graceExpiresAt?: string | null;
  cancelAtPeriodEnd?: boolean;
  effectiveAt?: string;
  source?: string;
}

function toPayload(input: FocusAddonLifecycleInput): FocusAddonLifecyclePayload {
  return {
    learnerId: input.learnerId,
    addOnId: "focus",
    status: input.status,
    origin: input.origin,
    externalRef: input.externalRef,
    currentPeriodEnd: input.currentPeriodEnd ?? null,
    graceExpiresAt: input.graceExpiresAt ?? null,
    cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
    catalogVersion: ADDON_CATALOG_VERSION,
    effectiveAt: input.effectiveAt ?? new Date().toISOString(),
  };
}

async function announce(db: Db, type: (typeof EVENTS)[keyof typeof EVENTS], input: FocusAddonLifecycleInput): Promise<AivoEvent<FocusAddonLifecyclePayload>> {
  const payload = toPayload(input);
  const event = await publish(db, {
    type,
    tenantId: input.tenantId,
    subjectId: input.learnerId,
    source: input.source ?? "billing",
    payload: payload as unknown as Record<string, unknown>,
  });
  return event as unknown as AivoEvent<FocusAddonLifecyclePayload>;
}

/** Announce EVENTS.FOCUS_ADDON_ACTIVATED (post-rail-confirmation ONLY). */
export const publishFocusAddonActivated = (db: Db, input: FocusAddonLifecycleInput) =>
  announce(db, EVENTS.FOCUS_ADDON_ACTIVATED, input);

/** Announce EVENTS.FOCUS_ADDON_DEACTIVATED. */
export const publishFocusAddonDeactivated = (db: Db, input: FocusAddonLifecycleInput) =>
  announce(db, EVENTS.FOCUS_ADDON_DEACTIVATED, input);

/** Announce EVENTS.FOCUS_ADDON_LIFECYCLE_CHANGED (grace / retry / hold / cancel-at-period-end). */
export const publishFocusAddonLifecycleChanged = (db: Db, input: FocusAddonLifecycleInput) =>
  announce(db, EVENTS.FOCUS_ADDON_LIFECYCLE_CHANGED, input);

const GRANTING = new Set<string>(ADDON_GRANTING_STATUSES);

/**
 * Apply one lifecycle payload to the projection. SET/UPSERT keyed on
 * (tenant, learner, add-on) — replay-safe even off the durable path. Returns
 * "blocked" when a cross-rail activation was refused.
 */
export async function applyFocusAddonLifecycle(
  db: Db,
  tenantId: string,
  p: FocusAddonLifecyclePayload,
): Promise<"applied" | "blocked"> {
  if (!isAddOnSubscriptionStatus(p.status)) return "blocked";
  const currentPeriodEnd = p.currentPeriodEnd ? new Date(p.currentPeriodEnd) : null;
  const graceExpiresAt = p.graceExpiresAt ? new Date(p.graceExpiresAt) : null;

  const [existing] = await db
    .select()
    .from(s.focusAddonEntitlements)
    .where(
      and(
        eq(s.focusAddonEntitlements.tenantId, tenantId),
        eq(s.focusAddonEntitlements.learnerId, p.learnerId),
        eq(s.focusAddonEntitlements.addOnId, p.addOnId),
      ),
    );

  // Cross-rail backstop: a live (granting) entitlement from another origin is
  // never silently replaced — the earlier rail keeps ownership.
  if (
    existing &&
    existing.origin !== p.origin &&
    GRANTING.has(existing.status) &&
    GRANTING.has(p.status)
  ) {
    return "blocked";
  }

  await db
    .insert(s.focusAddonEntitlements)
    .values({
      tenantId,
      learnerId: p.learnerId,
      addOnId: p.addOnId,
      status: p.status,
      origin: p.origin,
      externalRef: p.externalRef,
      currentPeriodEnd,
      graceExpiresAt,
      cancelAtPeriodEnd: p.cancelAtPeriodEnd,
      catalogVersion: p.catalogVersion,
    })
    .onConflictDoUpdate({
      target: [
        s.focusAddonEntitlements.tenantId,
        s.focusAddonEntitlements.learnerId,
        s.focusAddonEntitlements.addOnId,
      ],
      set: {
        status: p.status,
        origin: p.origin,
        externalRef: p.externalRef,
        currentPeriodEnd,
        graceExpiresAt,
        cancelAtPeriodEnd: p.cancelAtPeriodEnd,
        catalogVersion: p.catalogVersion,
        updatedAt: new Date(),
      },
    });
  return "applied";
}

let registered = false;
/**
 * Wire the Focus add-on lifecycle subscriber on all three events. Durable +
 * idempotent (event_consumer_offsets); the underlying upsert is replay-safe
 * off the durable path too. Idempotent registration; called from bootstrap.
 */
export function registerFocusAddonConsumer(): void {
  if (registered) return;
  registered = true;

  const handler = async (db: Db, event: AivoEvent) => {
    const p = event.payload as unknown as FocusAddonLifecyclePayload;
    const learnerId = p.learnerId || event.subjectId;
    const result = await applyFocusAddonLifecycle(db, event.tenantId, { ...p, learnerId });
    await appendAudit(db, {
      tenantId: event.tenantId,
      actorId: CONSUMER_ID,
      actorRole: "system",
      action: event.type === EVENTS.FOCUS_ADDON_ACTIVATED
        ? "focus_addon_activated"
        : event.type === EVENTS.FOCUS_ADDON_DEACTIVATED
          ? "focus_addon_deactivated"
          : "focus_addon_lifecycle_changed",
      resource: "billing/focus-addon",
      subjectId: learnerId,
      outcome: result === "blocked" ? "Blocked" : "OK",
      details: {
        status: p.status,
        origin: p.origin,
        cancelAtPeriodEnd: p.cancelAtPeriodEnd,
        catalogVersion: p.catalogVersion,
        ...(result === "blocked" ? { reason: "cross_rail_duplicate_or_invalid" } : {}),
      },
    });
  };

  subscribeDurable(EVENTS.FOCUS_ADDON_ACTIVATED, CONSUMER_ID, handler);
  subscribeDurable(EVENTS.FOCUS_ADDON_DEACTIVATED, CONSUMER_ID, handler);
  subscribeDurable(EVENTS.FOCUS_ADDON_LIFECYCLE_CHANGED, CONSUMER_ID, handler);
}

/** Test-only: clear the registration guard (mirrors tutorAddons). */
export function _resetFocusAddonConsumerForTests(): void {
  registered = false;
}
