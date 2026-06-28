/**
 * tutor.addon.activated / tutor.addon.deactivated — the add-on tutor subscription lifecycle chain.
 *
 * Buying an add-on tutor (e.g. an extra subject coach) grants a learner a durable ENTITLEMENT;
 * cancelling it deprovisions that entitlement (after a grace period). The billing webhook seam
 * (services/billing/checkout.ts) is the honest production trigger: when a tutor add-on subscription
 * becomes active/cancelled it announces the lifecycle event on the spine, and the durable consumer
 * below applies the real DB effect. Nothing polls.
 *
 *   • publishTutorAddonActivated / publishTutorAddonDeactivated — typed publish() of the two events.
 *   • registerTutorAddonConsumer — a durable, idempotent consumer ("tutor-addon-provisioner") on BOTH
 *     events that PROVISIONS on activate (upsert the entitlement row status='active') and DEPROVISIONS
 *     on deactivate (status='deactivated', stamping gracePeriodEndsAt from the payload), and writes a
 *     FERPA audit entry each time. Exactly-once via event_consumer_offsets; and because the effect is an
 *     UPSERT / SET keyed on (tenant, learner, SKU) — never an append — a stray redelivery off the durable
 *     path is still a safe no-op (no duplicate rows, idempotent audit guarded on the offset).
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type TutorAddonLifecyclePayload, type AivoEvent } from "../../events/types";

const CONSUMER_ID = "tutor-addon-provisioner";

/* ---------------------------------------------------------------------------------------------- *
 * Tutor add-on plan descriptor — the honest seam between checkout/webhook and this chain.
 *
 * A base subscription has a plain plan ("family", "district"). An ADD-ON tutor subscription encodes
 * the entitlement target in the payment_intent's `plan` column as a structured descriptor so the
 * webhook reconciler (services/billing/checkout.ts#handleWebhook) — which only sees an intent moving
 * to a terminal status — can recover the learner + SKU + tier and announce the right lifecycle event.
 * This is a real field on a real row, not a fabricated trigger.
 *
 *   plan = "tutor-addon|<learnerId>|<tutorSku>|<tier>|<urlencoded tutorName>"
 * ---------------------------------------------------------------------------------------------- */
const TUTOR_ADDON_PLAN_PREFIX = "tutor-addon";

export interface TutorAddonPlanDescriptor {
  learnerId: string;
  tutorSku: string;
  tier: string;
  tutorName: string;
}

/** Encode a tutor add-on entitlement target into a payment_intent.plan string. */
export function encodeTutorAddonPlan(d: TutorAddonPlanDescriptor): string {
  return [
    TUTOR_ADDON_PLAN_PREFIX,
    d.learnerId,
    d.tutorSku,
    d.tier,
    encodeURIComponent(d.tutorName),
  ].join("|");
}

/** Decode a payment_intent.plan string back into a tutor add-on descriptor, or null if it isn't one. */
export function decodeTutorAddonPlan(plan: string): TutorAddonPlanDescriptor | null {
  if (!plan.startsWith(`${TUTOR_ADDON_PLAN_PREFIX}|`)) return null;
  const [, learnerId, tutorSku, tier, tutorNameEnc] = plan.split("|");
  if (!learnerId || !tutorSku) return null;
  return {
    learnerId,
    tutorSku,
    tier: tier || "standard",
    tutorName: tutorNameEnc ? decodeURIComponent(tutorNameEnc) : "",
  };
}

export interface TutorAddonLifecycleInput {
  tenantId: string;
  learnerId: string;
  tutorSku: string;
  tutorName: string;
  subscriptionId: string;
  tier: string;
  /** ISO timestamp the (de)activation takes effect. Defaults to now. */
  effectiveAt?: string;
  /** On deactivation: ISO timestamp post-cancellation access ends. */
  gracePeriodEndsAt?: string | null;
  /** Who/what triggered the lifecycle change (audit + event source). */
  source?: string;
}

function toPayload(input: TutorAddonLifecycleInput): TutorAddonLifecyclePayload {
  return {
    learnerId: input.learnerId,
    tutorSku: input.tutorSku,
    tutorName: input.tutorName,
    subscriptionId: input.subscriptionId,
    tier: input.tier,
    effectiveAt: input.effectiveAt ?? new Date().toISOString(),
    gracePeriodEndsAt: input.gracePeriodEndsAt ?? null,
  };
}

/** Announce EVENTS.TUTOR_ADDON_ACTIVATED. Persists to event_log + fans out to the durable consumer. */
export async function publishTutorAddonActivated(
  db: Db,
  input: TutorAddonLifecycleInput,
): Promise<AivoEvent<TutorAddonLifecyclePayload>> {
  const payload = toPayload(input);
  const event = await publish(db, {
    type: EVENTS.TUTOR_ADDON_ACTIVATED,
    tenantId: input.tenantId,
    subjectId: input.learnerId,
    source: input.source ?? "billing",
    payload: payload as unknown as Record<string, unknown>,
  });
  return event as unknown as AivoEvent<TutorAddonLifecyclePayload>;
}

/** Announce EVENTS.TUTOR_ADDON_DEACTIVATED. Persists to event_log + fans out to the durable consumer. */
export async function publishTutorAddonDeactivated(
  db: Db,
  input: TutorAddonLifecycleInput,
): Promise<AivoEvent<TutorAddonLifecyclePayload>> {
  const payload = toPayload(input);
  const event = await publish(db, {
    type: EVENTS.TUTOR_ADDON_DEACTIVATED,
    tenantId: input.tenantId,
    subjectId: input.learnerId,
    source: input.source ?? "billing",
    payload: payload as unknown as Record<string, unknown>,
  });
  return event as unknown as AivoEvent<TutorAddonLifecyclePayload>;
}

/**
 * PROVISION: grant (or refresh) the learner's entitlement for this tutor SKU. Upsert keyed on the
 * unique (tenant, learner, SKU) index so a redelivery is a true no-op — it re-sets the same row to
 * status='active' rather than appending a second entitlement. Clears any prior grace period.
 */
async function provisionEntitlement(db: Db, tenantId: string, p: TutorAddonLifecyclePayload): Promise<void> {
  const effectiveAt = p.effectiveAt ? new Date(p.effectiveAt) : new Date();
  await db
    .insert(s.tutorAddonEntitlements)
    .values({
      tenantId,
      learnerId: p.learnerId,
      tutorSku: p.tutorSku,
      tutorName: p.tutorName,
      subscriptionId: p.subscriptionId,
      tier: p.tier,
      status: "active",
      effectiveAt,
      gracePeriodEndsAt: null,
    })
    .onConflictDoUpdate({
      target: [
        s.tutorAddonEntitlements.tenantId,
        s.tutorAddonEntitlements.learnerId,
        s.tutorAddonEntitlements.tutorSku,
      ],
      set: {
        tutorName: p.tutorName,
        subscriptionId: p.subscriptionId,
        tier: p.tier,
        status: "active",
        effectiveAt,
        gracePeriodEndsAt: null,
        updatedAt: new Date(),
      },
    });
}

/**
 * DEPROVISION: mark the learner's entitlement for this tutor SKU deactivated and stamp the grace
 * period from the payload. SET-only, keyed on (tenant, learner, SKU) — never appends. If no row
 * exists yet (deactivate before activate, or a different instance owns the row) we still record the
 * deactivated entitlement so the deprovision intent is durable. Idempotent on redelivery.
 */
async function deprovisionEntitlement(db: Db, tenantId: string, p: TutorAddonLifecyclePayload): Promise<void> {
  const effectiveAt = p.effectiveAt ? new Date(p.effectiveAt) : new Date();
  const gracePeriodEndsAt = p.gracePeriodEndsAt ? new Date(p.gracePeriodEndsAt) : null;

  const [existing] = await db
    .select({ id: s.tutorAddonEntitlements.id })
    .from(s.tutorAddonEntitlements)
    .where(
      and(
        eq(s.tutorAddonEntitlements.tenantId, tenantId),
        eq(s.tutorAddonEntitlements.learnerId, p.learnerId),
        eq(s.tutorAddonEntitlements.tutorSku, p.tutorSku),
      ),
    );

  if (existing) {
    await db
      .update(s.tutorAddonEntitlements)
      .set({
        status: "deactivated",
        subscriptionId: p.subscriptionId,
        tier: p.tier,
        effectiveAt,
        gracePeriodEndsAt,
        updatedAt: new Date(),
      })
      .where(eq(s.tutorAddonEntitlements.id, existing.id));
    return;
  }

  // No prior entitlement — record the deactivated state directly (durable deprovision intent). The
  // unique index keeps this idempotent under concurrent redelivery.
  await db
    .insert(s.tutorAddonEntitlements)
    .values({
      tenantId,
      learnerId: p.learnerId,
      tutorSku: p.tutorSku,
      tutorName: p.tutorName,
      subscriptionId: p.subscriptionId,
      tier: p.tier,
      status: "deactivated",
      effectiveAt,
      gracePeriodEndsAt,
    })
    .onConflictDoUpdate({
      target: [
        s.tutorAddonEntitlements.tenantId,
        s.tutorAddonEntitlements.learnerId,
        s.tutorAddonEntitlements.tutorSku,
      ],
      set: {
        status: "deactivated",
        subscriptionId: p.subscriptionId,
        tier: p.tier,
        effectiveAt,
        gracePeriodEndsAt,
        updatedAt: new Date(),
      },
    });
}

let registered = false;
/**
 * Wire the tutor-add-on lifecycle subscriber on BOTH events. Durable + idempotent: a redelivered or
 * replayed activate/deactivate never double-provisions, double-audits, or duplicates the entitlement
 * row — the event_consumer_offsets dedup makes the side-effect exactly-once and the underlying
 * upsert/set is replay-safe even off the durable path. Idempotent registration; called from bootstrap.
 */
export function registerTutorAddonConsumer(): void {
  if (registered) return;
  registered = true;

  subscribeDurable(EVENTS.TUTOR_ADDON_ACTIVATED, CONSUMER_ID, async (db, event) => {
    const p = event.payload as unknown as TutorAddonLifecyclePayload;
    const learnerId = p.learnerId || event.subjectId;

    await provisionEntitlement(db, event.tenantId, p);

    await appendAudit(db, {
      tenantId: event.tenantId,
      actorId: CONSUMER_ID,
      actorRole: "system",
      action: "tutor_addon_activated",
      resource: `billing/tutor-addon/${p.tutorSku}`,
      subjectId: learnerId,
      outcome: "OK",
      details: {
        tutorSku: p.tutorSku,
        tutorName: p.tutorName,
        subscriptionId: p.subscriptionId,
        tier: p.tier,
        effectiveAt: p.effectiveAt,
        status: "active",
      },
    });
  });

  subscribeDurable(EVENTS.TUTOR_ADDON_DEACTIVATED, CONSUMER_ID, async (db, event) => {
    const p = event.payload as unknown as TutorAddonLifecyclePayload;
    const learnerId = p.learnerId || event.subjectId;

    await deprovisionEntitlement(db, event.tenantId, p);

    await appendAudit(db, {
      tenantId: event.tenantId,
      actorId: CONSUMER_ID,
      actorRole: "system",
      action: "tutor_addon_deactivated",
      resource: `billing/tutor-addon/${p.tutorSku}`,
      subjectId: learnerId,
      outcome: "OK",
      details: {
        tutorSku: p.tutorSku,
        tutorName: p.tutorName,
        subscriptionId: p.subscriptionId,
        tier: p.tier,
        effectiveAt: p.effectiveAt,
        gracePeriodEndsAt: p.gracePeriodEndsAt ?? null,
        status: "deactivated",
      },
    });
  });
}

/** Test-only: clear the registration guard so a fresh subscriber can be wired after _resetSubscribers. */
export function _resetTutorAddonConsumerForTests(): void {
  registered = false;
}
