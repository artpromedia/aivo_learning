/**
 * AIVO Pad waitlist + refundable reservation deposits (design_handoff_aivo_pad).
 *
 * The public marketing intake behind `POST /api/waitlist`: validated sign-ups
 * dedupe on normalized email (→ 409 to the client), and the optional deposit
 * plan charges a refundable amount (≥ minDeposit) through the country-aware
 * S6 gateway adapters (Stripe / Razorpay / M-Pesa — sandbox seam in dev, real
 * PSP calls when credentials are configured). Reservation lifecycle:
 *   created → held      (immediate for synchronous charges; via webhook for
 *                        redirect/STK gateways)
 *   held    → refunded  (refund endpoint — owner or billing admin)
 *
 * Rows are scoped to the public content tenant (same scoping as the marketing
 * blog): these are pre-sale marketing records, not tenant learner data. No
 * student PII is collected anywhere in this flow, and emails never leave the
 * server unmasked on admin surfaces.
 *
 * Live-PSP maturity note (same S6 seam as the tenant checkout): live Stripe
 * charges create a bare PaymentIntent (no payment-method collection yet) and
 * report `pending`; Razorpay/M-Pesa live flows are pending-until-webhook. The
 * UI renders pending receipts as "payment processing" — never as held — and
 * only the webhook (payment_intent.succeeded / HMAC-verified gateway events)
 * flips a reservation to held.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publicContentTenantId } from "../blog/service";
import { gatewayForCountry, gatewayByName } from "../billing/gateways";
import {
  AIVO_PAD_CONFIG,
  padVariantById,
  isPadVariantId,
  PAD_RELATIONSHIPS,
  type PadRelationship,
} from "@/lib/aivo-pad";
import type { PadDeposit } from "@/lib/contracts/types";

export const PAD_PRODUCT_ID = "aivo-pad";

/**
 * PSP callback base for deposit confirmations. Each gateway's dashboard must
 * point its webhook at `${SITE_URL}${PAD_DEPOSIT_WEBHOOK_PATH}/<gateway>`
 * (gateway ∈ stripe | razorpay | mpesa); the route verifies the signature via
 * the matching *_WEBHOOK_SECRET and reconciles the reservation.
 */
export const PAD_DEPOSIT_WEBHOOK_PATH = "/api/waitlist/deposit/webhook";

export function normalizePadEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Mask an email for admin/billing display: "sa•••@gmail.com". */
export function maskPadEmail(email: string): string {
  const [user = "", domain = ""] = String(email).split("@");
  return `${user.slice(0, 2)}•••@${domain}`;
}

export interface PadSignupInput {
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  relationship: PadRelationship;
  organization: string;
  preferredColor: string;
  estimatedQuantity: string;
  intendedUse: string;
  comments: string;
  marketingConsent: boolean;
  marketingSource: string;
  plan: "free" | "deposit";
  source: {
    pageUrl: string;
    referrer: string;
    utmSource: string;
    utmMedium: string;
    utmCampaign: string;
    utmContent: string;
    utmTerm: string;
  };
  locale: string;
}

export type PadSignupResult =
  | { kind: "created"; signup: s.PadWaitlistSignupRow }
  | { kind: "duplicate"; signup: s.PadWaitlistSignupRow };

export async function createPadSignup(db: Db, input: PadSignupInput): Promise<PadSignupResult> {
  const tenantId = publicContentTenantId();
  const emailNorm = normalizePadEmail(input.email);
  const findExisting = () =>
    db
      .select()
      .from(s.padWaitlistSignups)
      .where(
        and(
          eq(s.padWaitlistSignups.tenantId, tenantId),
          eq(s.padWaitlistSignups.productId, PAD_PRODUCT_ID),
          eq(s.padWaitlistSignups.emailNorm, emailNorm),
        ),
      )
      .limit(1);
  const existing = await findExisting();
  if (existing.length > 0) return { kind: "duplicate", signup: existing[0] };

  const preferredColor = isPadVariantId(input.preferredColor) ? input.preferredColor : AIVO_PAD_CONFIG.variants[0].id;
  try {
    const [row] = await db
      .insert(s.padWaitlistSignups)
      .values({
        tenantId,
        productId: PAD_PRODUCT_ID,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email.trim(),
        emailNorm,
        country: input.country,
        relationship: input.relationship,
        organization: input.organization,
        preferredColor,
        estimatedQuantity: input.estimatedQuantity,
        intendedUse: input.intendedUse,
        comments: input.comments,
        marketingConsent: input.marketingConsent,
        marketingSource: input.marketingSource,
        plan: input.plan,
        source: input.source,
        locale: input.locale,
      })
      .returning();
    return { kind: "created", signup: row };
  } catch (err) {
    // The unique index closes the check-then-insert race: a concurrent insert
    // of the same email lands here and is reported as the duplicate it is.
    if (String(err).includes("pad_waitlist_email_uq")) {
      const raced = await findExisting();
      if (raced.length > 0) return { kind: "duplicate", signup: raced[0] };
    }
    throw err;
  }
}

/** Update an existing sign-up's preferred color (the "change your color anytime" promise). */
export async function updatePadSignupColor(db: Db, signupId: string, color: string): Promise<void> {
  if (!isPadVariantId(color)) return;
  await db
    .update(s.padWaitlistSignups)
    .set({ preferredColor: color, updatedAt: new Date() })
    .where(and(eq(s.padWaitlistSignups.tenantId, publicContentTenantId()), eq(s.padWaitlistSignups.id, signupId)));
}

function reservationCode(): string {
  // Human-friendly receipt id, e.g. RSV-8F2KQ4TC (no ambiguous 0/O/1/I).
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `RSV-${out}`;
}

export interface PadDepositReceipt {
  reservationId: string;
  code: string;
  amountCents: number;
  currency: string;
  gateway: string;
  status: "held" | "pending" | "failed";
  /** Hosted-checkout redirect for gateways that need one (Razorpay). */
  redirectUrl?: string;
  sandbox: boolean;
}

/**
 * Charge a refundable deposit for an existing sign-up and persist the
 * reservation. Synchronous gateways (Stripe, incl. the dev sandbox) hold the
 * reservation immediately; redirect/STK gateways stay `pending` until their
 * webhook confirms. In the dev sandbox (no PSP credentials) pending charges
 * are held immediately too, so the local flow completes end-to-end.
 */
export async function createPadDepositCheckout(
  db: Db,
  signup: s.PadWaitlistSignupRow,
  amountCents: number,
): Promise<PadDepositReceipt> {
  const tenantId = publicContentTenantId();
  const variant = padVariantById(signup.preferredColor);
  const gateway = gatewayForCountry(signup.country.toLowerCase());
  const code = reservationCode();

  const [reservation] = await db
    .insert(s.padReservations)
    .values({
      tenantId,
      code,
      signupId: signup.id,
      email: signup.email,
      emailNorm: signup.emailNorm,
      color: signup.preferredColor,
      colorName: variant?.name ?? signup.preferredColor,
      amountCents,
      currency: AIVO_PAD_CONFIG.currency,
      gateway: gateway.name,
      country: signup.country,
      status: "created",
    })
    .returning();

  const charge = await gateway.charge({
    intentId: reservation.id,
    amountCents,
    currency: AIVO_PAD_CONFIG.currency,
    plan: "aivo-pad-deposit",
    idempotencyKey: `pad-deposit:${signup.emailNorm}:${code}`,
  });

  const held = charge.status === "succeeded" || (charge.sandbox && charge.status === "pending");
  const status: PadDepositReceipt["status"] = charge.status === "failed" ? "failed" : held ? "held" : "pending";
  await db
    .update(s.padReservations)
    .set({
      gatewayRef: charge.gatewayRef,
      status: charge.status === "failed" ? "canceled" : held ? "held" : "created",
      updatedAt: new Date(),
    })
    .where(eq(s.padReservations.id, reservation.id));

  await db
    .update(s.padWaitlistSignups)
    .set({ plan: "deposit", updatedAt: new Date() })
    .where(eq(s.padWaitlistSignups.id, signup.id));

  await appendAudit(db, {
    tenantId,
    actorId: "public-waitlist",
    actorRole: "system",
    action: "pad_deposit_checkout",
    resource: `pad-reservation:${reservation.id}`,
    details: { code, amountCents, gateway: gateway.name, status, sandbox: charge.sandbox },
  });

  return {
    reservationId: reservation.id,
    code,
    amountCents,
    currency: AIVO_PAD_CONFIG.currency,
    gateway: gateway.name,
    status,
    redirectUrl: charge.redirectUrl,
    sandbox: charge.sandbox,
  };
}

/**
 * Reconcile a PSP webhook for a pad deposit: verified events flip the matching
 * reservation created → held (succeeded) or created → canceled (failed).
 * Idempotent — terminal states never regress.
 */
export async function handlePadDepositWebhook(
  db: Db,
  gatewayName: string,
  rawBody: string,
  signature: string,
): Promise<{ ok: boolean; reservationId?: string }> {
  const gateway = gatewayByName(gatewayName);
  if (!gateway) return { ok: false };
  const event = gateway.verifyWebhook(rawBody, signature);
  if (!event) return { ok: false };

  const rows = await db
    .select()
    .from(s.padReservations)
    .where(and(eq(s.padReservations.tenantId, publicContentTenantId()), eq(s.padReservations.gatewayRef, event.gatewayRef)))
    .limit(1);
  const reservation = rows[0];
  if (!reservation) return { ok: true };
  if (reservation.status === "held" || reservation.status === "refunded" || reservation.status === "canceled") {
    return { ok: true, reservationId: reservation.id };
  }

  await db
    .update(s.padReservations)
    .set({ status: event.status === "succeeded" ? "held" : "canceled", updatedAt: new Date() })
    .where(eq(s.padReservations.id, reservation.id));
  await appendAudit(db, {
    tenantId: reservation.tenantId,
    actorId: "psp-webhook",
    actorRole: "system",
    action: "pad_deposit_webhook",
    resource: `pad-reservation:${reservation.id}`,
    details: { gateway: gatewayName, status: event.status },
  });
  return { ok: true, reservationId: reservation.id };
}

export type PadRefundOutcome = "refunded" | "not_found" | "not_refundable" | "refund_failed";

/**
 * Refund a held deposit: execute the PSP refund through the gateway adapter
 * (sandbox seam in dev; live Stripe REST refund keyed on the PaymentIntent),
 * then flip the row held → refunded. A failed PSP refund never flips the row —
 * the money must actually move (or be honestly sandboxed) before we claim it
 * did. `ownerEmailNorm` scopes self-service refunds to the depositor's own
 * reservations; admin callers pass null.
 */
export async function refundPadReservation(
  db: Db,
  reservationId: string,
  actor: { id: string; role: string },
  ownerEmailNorm: string | null,
): Promise<PadRefundOutcome> {
  const tenantId = publicContentTenantId();
  const rows = await db
    .select()
    .from(s.padReservations)
    .where(and(eq(s.padReservations.tenantId, tenantId), eq(s.padReservations.id, reservationId)))
    .limit(1);
  const reservation = rows[0];
  if (!reservation) return "not_found";
  if (ownerEmailNorm !== null && reservation.emailNorm !== ownerEmailNorm) return "not_found";
  if (reservation.status !== "held") return "not_refundable";

  const gateway = gatewayByName(reservation.gateway);
  const psp = gateway
    ? await gateway.refund({
        gatewayRef: reservation.gatewayRef,
        amountCents: reservation.amountCents,
        currency: reservation.currency,
        idempotencyKey: `pad-refund:${reservation.code}`,
      })
    : { status: "failed" as const, sandbox: false };
  if (psp.status === "failed") {
    await appendAudit(db, {
      tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "pad_deposit_refund_failed",
      resource: `pad-reservation:${reservation.id}`,
      details: { code: reservation.code, amountCents: reservation.amountCents, gateway: reservation.gateway },
    });
    return "refund_failed";
  }

  await db
    .update(s.padReservations)
    .set({ status: "refunded", refundedAt: new Date(), updatedAt: new Date() })
    .where(eq(s.padReservations.id, reservation.id));
  await appendAudit(db, {
    tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "pad_deposit_refund",
    resource: `pad-reservation:${reservation.id}`,
    details: {
      code: reservation.code,
      amountCents: reservation.amountCents,
      gateway: reservation.gateway,
      pspStatus: psp.status,
      sandbox: psp.sandbox,
    },
  });
  return "refunded";
}

/* ---------------- reads ---------------- */

export type PadDepositView = PadDeposit;

function depositView(row: s.PadReservationRow): PadDepositView {
  return {
    id: row.id,
    code: row.code,
    maskedEmail: maskPadEmail(row.email),
    color: row.color,
    colorName: row.colorName,
    amountCents: row.amountCents,
    currency: row.currency,
    gateway: row.gateway,
    status: row.status as PadDepositView["status"],
    createdAt: row.createdAt.toISOString(),
  };
}

/** The signed-in user's own deposits (parent billing panel) — matched on session email. */
export async function listOwnPadDeposits(db: Db, email: string): Promise<PadDepositView[]> {
  if (!email) return [];
  const rows = await db
    .select()
    .from(s.padReservations)
    .where(
      and(
        eq(s.padReservations.tenantId, publicContentTenantId()),
        eq(s.padReservations.emailNorm, normalizePadEmail(email)),
      ),
    )
    .orderBy(desc(s.padReservations.createdAt));
  return rows.map(depositView);
}

export interface PadWaitlistAdminView {
  kpis: {
    signups: number;
    depositsHeld: number;
    depositValueCents: number;
    /** Held deposits as a share of all sign-ups, 0–100. */
    conversionPct: number;
  };
  rows: Array<{
    id: string;
    maskedEmail: string;
    country: string;
    relationship: string;
    plan: "free" | "deposit";
    depositAmountCents: number;
    color: string;
    colorName: string;
    createdAt: string;
    status: "subscribed" | "held" | "refunded" | "canceled" | "pending";
    reservationId: string | null;
    refundable: boolean;
  }>;
  colorMix: Array<{ color: string; colorName: string; swatch: string; count: number }>;
}

/** Platform-admin "AIVO Pad waitlist" view: KPIs + masked table rows + color mix. */
export async function padWaitlistAdminView(db: Db): Promise<PadWaitlistAdminView> {
  const tenantId = publicContentTenantId();
  const signups = await db
    .select()
    .from(s.padWaitlistSignups)
    .where(and(eq(s.padWaitlistSignups.tenantId, tenantId), eq(s.padWaitlistSignups.productId, PAD_PRODUCT_ID)))
    .orderBy(desc(s.padWaitlistSignups.createdAt));
  const reservations = await db
    .select()
    .from(s.padReservations)
    .where(eq(s.padReservations.tenantId, tenantId))
    .orderBy(desc(s.padReservations.createdAt));

  const bySignup = new Map<string, s.PadReservationRow>();
  const byEmail = new Map<string, s.PadReservationRow>();
  for (const r of reservations) {
    // Latest reservation wins (rows are newest-first, keep the first seen).
    if (r.signupId && !bySignup.has(r.signupId)) bySignup.set(r.signupId, r);
    if (!byEmail.has(r.emailNorm)) byEmail.set(r.emailNorm, r);
  }

  const rows = signups.map((sg) => {
    const res = bySignup.get(sg.id) ?? byEmail.get(sg.emailNorm) ?? null;
    const variant = padVariantById(sg.preferredColor);
    const status: PadWaitlistAdminView["rows"][number]["status"] = !res
      ? "subscribed"
      : res.status === "held"
        ? "held"
        : res.status === "refunded"
          ? "refunded"
          : res.status === "canceled"
            ? "canceled"
            : "pending";
    return {
      id: sg.id,
      maskedEmail: maskPadEmail(sg.email),
      country: sg.country,
      relationship: sg.relationship,
      plan: (res ? "deposit" : sg.plan) as "free" | "deposit",
      depositAmountCents: res?.amountCents ?? 0,
      color: sg.preferredColor,
      colorName: variant?.name ?? sg.preferredColor,
      createdAt: sg.createdAt.toISOString(),
      status,
      reservationId: res?.id ?? null,
      refundable: res?.status === "held",
    };
  });

  const held = reservations.filter((r) => r.status === "held");
  const colorMix = AIVO_PAD_CONFIG.variants.map((v) => ({
    color: v.id,
    colorName: v.name,
    swatch: v.swatch,
    count: signups.filter((sg) => sg.preferredColor === v.id).length,
  }));

  return {
    kpis: {
      signups: signups.length,
      depositsHeld: held.length,
      depositValueCents: held.reduce((a, r) => a + r.amountCents, 0),
      conversionPct: signups.length ? Math.round((held.length / signups.length) * 100) : 0,
    },
    rows,
    colorMix,
  };
}

/** Fetch one signup by id (deposit step 2 references the signup created in step 1). */
export async function getPadSignup(db: Db, signupId: string): Promise<s.PadWaitlistSignupRow | null> {
  const rows = await db
    .select()
    .from(s.padWaitlistSignups)
    .where(and(eq(s.padWaitlistSignups.tenantId, publicContentTenantId()), eq(s.padWaitlistSignups.id, signupId)))
    .limit(1);
  return rows[0] ?? null;
}

/** Relationship guard shared with the route's validator. */
export function isPadRelationship(value: string): value is PadRelationship {
  return (PAD_RELATIONSHIPS as string[]).includes(value);
}

/** Count rows quickly (used by the admin KPI fixtures test). */
export async function countPadSignups(db: Db): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(s.padWaitlistSignups)
    .where(eq(s.padWaitlistSignups.tenantId, publicContentTenantId()));
  return Number(row?.n ?? 0);
}
