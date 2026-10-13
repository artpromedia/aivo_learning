/**
 * Checkout + webhook + dunning (S6). Turns the display-only "initiated" checkout into a real
 * persisted lifecycle: create a payment_intent, charge via the country's gateway adapter (sandbox or
 * live), record an attempt, and reconcile asynchronously from the gateway webhook (idempotent). A
 * dunning schedule drives retries for non-self-retrying gateways (Razorpay/M-Pesa). Ported from
 * aivolearning's billing-svc + dunning machine. Tenant-scoped + audited.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { authorizeEnrollment } from "@aivo/billing-entitlements/qualification";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { gatewayForCountry, gatewayByName, type WebhookEvent, type WebhookAttribution } from "./gateways";
import {
  decodeTutorAddonPlan,
  publishTutorAddonActivated,
  publishTutorAddonDeactivated,
} from "./tutorAddons";
import {
  decodeFocusAddonPlan,
  publishFocusAddonActivated,
  publishFocusAddonDeactivated,
} from "./focusAddons";

/** Base consumer plans purchasable via the BFF checkout fallback. */
const SELF_SERVE_BASE_PLANS = new Set(["pro", "premium"]);

/**
 * Announce a base consumer-plan (pro/premium) lifecycle on the spine when the
 * BFF checkout fallback's payment settles. The durable "learner-plan-provisioner"
 * consumer (services/billing/learnerPlans.ts) grants the learner's plan from
 * this event (learner_plan_assignments), so a paid checkout produces a working
 * entitlement. The learner is resolved from the WEBHOOK PAYLOAD's checkout
 * metadata first (the checkout session stamps aivo_learner_id — authoritative,
 * concurrency-safe); the intent's audit trail is only a last-resort fallback
 * for legacy sessions created before metadata stamping, matched by session id
 * where possible. No-op for tutor add-on intents (handled by
 * emitTutorAddonLifecycle) and non-self-serve plans.
 */
async function emitBasePlanLifecycle(
  db: Db,
  intent: s.PaymentIntentRow,
  status: "succeeded" | "failed",
  attribution?: WebhookAttribution,
): Promise<void> {
  if (!SELF_SERVE_BASE_PLANS.has(intent.plan)) return;
  let learnerId = attribution?.learnerId ?? "";
  let selectedSubjects = attribution?.selectedSubjects ?? [];
  if (!learnerId) {
    // Last resort: recover the learner from the checkout's audit trail. Prefer the audit row whose
    // recorded sessionId matches THIS intent's gateway ref so concurrent checkouts don't cross
    // wires; only then fall back to the tenant's most recent checkout.
    const recent = await db
      .select({ subjectId: s.auditEvents.subjectId, details: s.auditEvents.details })
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, intent.tenantId), eq(s.auditEvents.action, "start_learner_checkout")))
      .orderBy(desc(s.auditEvents.seq))
      .limit(50);
    const matching = recent.find((row) => {
      const d = row.details as { sessionId?: unknown; selectedSubjects?: unknown } | null;
      return !!d && typeof d.sessionId === "string" && d.sessionId === intent.gatewayRef;
    });
    const chosen = matching ?? recent[0];
    learnerId = chosen?.subjectId || "";
    if (selectedSubjects.length === 0) {
      const d = chosen?.details as { selectedSubjects?: unknown } | null;
      if (d && Array.isArray(d.selectedSubjects)) {
        selectedSubjects = d.selectedSubjects.filter((v): v is string => typeof v === "string");
      }
    }
  }
  await publish(db, {
    type: status === "succeeded" ? EVENTS.BILLING_PLAN_ACTIVATED : EVENTS.BILLING_PLAN_DEACTIVATED,
    tenantId: intent.tenantId,
    subjectId: learnerId,
    source: "billing",
    payload: {
      planId: intent.plan,
      intentId: intent.id,
      gatewayRef: intent.gatewayRef,
      learnerId,
      selectedSubjects,
      source: "bff-checkout-fallback",
    },
  });
}

/** Grace window granted to a learner after a tutor add-on subscription is cancelled. */
const TUTOR_ADDON_GRACE_DAYS = 14;
const DAY_MS_GRACE = 86_400_000;

/**
 * Honest publisher seam for the tutor add-on lifecycle (PRD chain #10). The webhook is where a tutor
 * add-on subscription becomes terminal: a `succeeded` payment ACTIVATES the add-on (provision the
 * learner's entitlement); a terminal `failed` (cancelled / final dunning) DEACTIVATES it. We recover
 * the learner + SKU + tier from the intent's structured `plan` descriptor (set at checkout) — a real
 * field on a real row — and announce the lifecycle event on the spine. No-op for base-plan intents.
 */
async function emitTutorAddonLifecycle(db: Db, intent: s.PaymentIntentRow, status: "succeeded" | "failed"): Promise<void> {
  const descriptor = decodeTutorAddonPlan(intent.plan);
  if (!descriptor) return; // not a tutor add-on subscription — nothing to do

  const now = new Date();
  if (status === "succeeded") {
    await publishTutorAddonActivated(db, {
      tenantId: intent.tenantId,
      learnerId: descriptor.learnerId,
      tutorSku: descriptor.tutorSku,
      tutorName: descriptor.tutorName,
      subscriptionId: intent.id,
      tier: descriptor.tier,
      effectiveAt: now.toISOString(),
      source: "billing-webhook",
    });
    return;
  }
  // Terminal failure → cancellation: deprovision after a grace window.
  await publishTutorAddonDeactivated(db, {
    tenantId: intent.tenantId,
    learnerId: descriptor.learnerId,
    tutorSku: descriptor.tutorSku,
    tutorName: descriptor.tutorName,
    subscriptionId: intent.id,
    tier: descriptor.tier,
    effectiveAt: now.toISOString(),
    gracePeriodEndsAt: new Date(now.getTime() + TUTOR_ADDON_GRACE_DAYS * DAY_MS_GRACE).toISOString(),
    source: "billing-webhook",
  });
}

/**
 * Honest publisher seam for the FOCUS add-on lifecycle. The webhook is where
 * the add-on subscription becomes real: a `succeeded` payment ACTIVATES the
 * per-learner Focus entitlement; a terminal `failed` DEACTIVATES it. Learner
 * recovered from the intent's structured `plan` descriptor
 * ("focus-addon|<learnerId>", set at checkout) or the webhook attribution
 * metadata (aivo_learner_id). One paid month per cycle; the Stripe
 * subscription reference (gatewayRef) is the replay-protection key. NO-OP
 * for base-plan and tutor-addon intents — Focus lifecycle never touches
 * plan subscriptions, and cancelling Focus never cancels Pro/Premium.
 */
async function emitFocusAddonLifecycle(
  db: Db,
  intent: s.PaymentIntentRow,
  status: "succeeded" | "failed",
  attribution?: WebhookAttribution,
): Promise<void> {
  const descriptor = decodeFocusAddonPlan(intent.plan);
  if (!descriptor) return; // not a Focus add-on subscription — nothing to do
  const learnerId = descriptor.learnerId || attribution?.learnerId || "";
  if (!learnerId) return; // never guess a learner for an entitlement grant
  const now = new Date();
  if (status === "succeeded") {
    await publishFocusAddonActivated(db, {
      tenantId: intent.tenantId,
      learnerId,
      status: "active",
      origin: "stripe",
      externalRef: intent.gatewayRef || intent.id,
      currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
      effectiveAt: now.toISOString(),
      source: "billing-webhook",
    });
    return;
  }
  // Terminal failure/cancellation of the FOCUS subscription only. Grace and
  // billing-retry states arrive from the canonical rails (billing-svc) as
  // focus.addon.lifecycle_changed — a hard terminal here ends the grant.
  await publishFocusAddonDeactivated(db, {
    tenantId: intent.tenantId,
    learnerId,
    status: "expired",
    origin: "stripe",
    externalRef: intent.gatewayRef || intent.id,
    effectiveAt: now.toISOString(),
    source: "billing-webhook",
  });
}

/** Per-country pricing (real amounts in minor units + ISO currency). */
export const PRICING: Record<string, { amountCents: number; currency: string }> = {
  us: { amountCents: 1900, currency: "USD" }, // $19.00
  in: { amountCents: 99900, currency: "INR" }, // ₹999.00
  ke: { amountCents: 150000, currency: "KES" }, // KSh 1,500.00
};

export function priceFor(country: string): { amountCents: number; currency: string } {
  return PRICING[country] ?? PRICING.us;
}

export interface CheckoutInitiation {
  intentId: string;
  gateway: string;
  status: string;
  reference: string;
  redirectUrl?: string;
  sandbox: boolean;
}

/** Create + charge a payment intent for a country/plan. Idempotent on (tenant, actor, country, plan,
 *  day) so a double-submit reuses the intent rather than double-charging. */
export async function initiateCheckout(db: Db, actor: Actor, country: string, plan: string): Promise<CheckoutInitiation> {
  await authorizeEnrollment(db, { operation: "checkout", tenantId: actor.tenantId, learnerId: null, planId: plan });
  const gw = gatewayForCountry(country);
  const { amountCents, currency } = priceFor(country);
  const idempotencyKey = `${actor.tenantId}:${actor.id}:${country}:${plan}:${new Date().toISOString().slice(0, 10)}`;

  const existing = await db.select().from(s.paymentIntents).where(and(eq(s.paymentIntents.tenantId, actor.tenantId), eq(s.paymentIntents.idempotencyKey, idempotencyKey)));
  if (existing[0] && existing[0].status !== "failed") {
    const e = existing[0];
    return { intentId: e.id, gateway: e.gateway, status: e.status, reference: e.gatewayRef || e.id, sandbox: e.gatewayRef.startsWith("sbx_") };
  }

  const [intent] = await db
    .insert(s.paymentIntents)
    .values({ tenantId: actor.tenantId, actorId: actor.id, country, gateway: gw.name, plan, amountCents, currency, status: "created", idempotencyKey })
    .returning();

  const charge = await gw.charge({ intentId: intent.id, amountCents, currency, plan, idempotencyKey });
  await db.update(s.paymentIntents).set({ status: charge.status, gatewayRef: charge.gatewayRef, updatedAt: new Date() }).where(eq(s.paymentIntents.id, intent.id));
  await db.insert(s.paymentAttempts).values({ tenantId: actor.tenantId, intentId: intent.id, attempt: 1, status: charge.status, detail: charge.sandbox ? "sandbox" : "live" });

  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "initiate_checkout", resource: `billing/${gw.name}`, subjectId: intent.id,
    details: { country, plan, amountCents, currency, status: charge.status, sandbox: charge.sandbox },
  });

  return { intentId: intent.id, gateway: gw.name, status: charge.status, reference: charge.gatewayRef, redirectUrl: charge.redirectUrl, sandbox: charge.sandbox };
}

/** Reconcile a gateway webhook (idempotent): verify signature, then move the intent to its terminal
 *  status once. A replay of the same event is a no-op. */
export async function handleWebhook(db: Db, gatewayName: string, rawBody: string, signature: string): Promise<{ ok: boolean; status?: string }> {
  const gw = gatewayByName(gatewayName);
  if (!gw) return { ok: false };
  const event: WebhookEvent | null = gw.verifyWebhook(rawBody, signature);
  if (!event) return { ok: false };

  const [intent] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.gatewayRef, event.gatewayRef));
  if (!intent) return { ok: false };
  if (intent.status === "succeeded" || intent.status === "canceled") return { ok: true, status: intent.status }; // already terminal — idempotent

  await db.update(s.paymentIntents).set({ status: event.status, updatedAt: new Date() }).where(eq(s.paymentIntents.id, intent.id));
  const prior = await db.select().from(s.paymentAttempts).where(eq(s.paymentAttempts.intentId, intent.id));
  await db.insert(s.paymentAttempts).values({ tenantId: intent.tenantId, intentId: intent.id, attempt: prior.length + 1, status: event.status, detail: "webhook" });
  await appendAudit(db, { tenantId: intent.tenantId, actorId: "gateway-webhook", actorRole: "system", action: "payment_webhook", resource: `billing/${gatewayName}`, subjectId: intent.id, details: { status: event.status } });

  // Tutor add-on lifecycle (PRD chain #10): a tutor-add-on subscription becoming terminal here
  // provisions/deprovisions the learner's entitlement via the spine. No-op for base-plan intents.
  // The webhook itself is already idempotent (terminal intents short-circuit above), so this fires once.
  await emitTutorAddonLifecycle(db, intent, event.status);
  // Focus add-on lifecycle: same honest post-rail trigger, independent of the
  // base plan chain (no-op for non-focus intents).
  await emitFocusAddonLifecycle(db, intent, event.status, event.attribution);
  // Base consumer-plan (pro/premium) lifecycle: a self-serve checkout settling
  // here grants (or, on failure, revokes) the learner's plan via the spine, so
  // a real payment actually moves the learner off Free. No-op for add-on intents.
  await emitBasePlanLifecycle(db, intent, event.status, event.attribution);

  return { ok: true, status: event.status };
}

// ---- Dunning (failed-payment recovery for gateways that don't self-retry) -----------------------

const DUNNING_OFFSETS_DAYS = [0, 3, 7, 14]; // attempt 1 immediate, then +3d, +7d, +14d, then suspend
const DAY_MS = 86_400_000;

/** When the next dunning attempt is due (null = exhausted → suspend). Pure. */
export function nextDunningAt(attempt: number, from: Date = new Date()): Date | null {
  const offset = DUNNING_OFFSETS_DAYS[attempt - 1];
  return offset === undefined ? null : new Date(from.getTime() + offset * DAY_MS);
}

export interface DunningResult {
  retried: number;
  suspended: number;
}

/** Advance dunning for the tenant's unpaid intents whose next retry is due. Tenant-scoped + audited. */
export async function runDunning(db: Db, actor: Actor, now: Date = new Date()): Promise<DunningResult> {
  const unpaid = await db.select().from(s.paymentIntents).where(and(eq(s.paymentIntents.tenantId, actor.tenantId), inArray(s.paymentIntents.status, ["pending", "failed"])));
  let retried = 0;
  let suspended = 0;
  for (const intent of unpaid) {
    const attempts = await db.select().from(s.paymentAttempts).where(eq(s.paymentAttempts.intentId, intent.id)).orderBy(desc(s.paymentAttempts.attempt));
    const lastAttempt = attempts[0]?.attempt ?? 0;
    const lastAt = attempts[0]?.attemptedAt ?? intent.createdAt;
    const dueAt = nextDunningAt(lastAttempt + 1, lastAt);

    if (dueAt === null) {
      await db.update(s.paymentIntents).set({ status: "canceled", updatedAt: now }).where(eq(s.paymentIntents.id, intent.id));
      await db.insert(s.paymentAttempts).values({ tenantId: actor.tenantId, intentId: intent.id, attempt: lastAttempt + 1, status: "suspended", detail: "dunning exhausted" });
      suspended += 1;
      continue;
    }
    if (dueAt.getTime() > now.getTime()) continue; // not due yet

    const gw = gatewayByName(intent.gateway);
    const charge = gw ? await gw.charge({ intentId: intent.id, amountCents: intent.amountCents, currency: intent.currency, plan: intent.plan, idempotencyKey: `${intent.idempotencyKey}:r${lastAttempt + 1}` }) : null;
    const status = charge?.status ?? "failed";
    await db.insert(s.paymentAttempts).values({ tenantId: actor.tenantId, intentId: intent.id, attempt: lastAttempt + 1, status, detail: "dunning retry" });
    await db.update(s.paymentIntents).set({ status, gatewayRef: charge?.gatewayRef ?? intent.gatewayRef, updatedAt: now }).where(eq(s.paymentIntents.id, intent.id));
    retried += 1;
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "run_dunning", resource: "billing/dunning", details: { retried, suspended } });
  return { retried, suspended };
}
