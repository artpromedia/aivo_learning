/**
 * Payment gateways (S6). One `PaymentGateway` interface, three adapters (Stripe / Razorpay / M-Pesa)
 * and a country→gateway factory — ported from aivolearning's billing-svc. The selection, amount,
 * currency and idempotency logic is REAL; the live charge call is env-gated behind a sandbox seam
 * (no creds → a deterministic sandbox result), mirroring the LLM/ASR seams elsewhere in this backend.
 * Webhook verification is a real HMAC-SHA256 check when the signing secret is set.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export interface ChargeInput {
  intentId: string;
  amountCents: number;
  currency: string;
  plan: string;
  idempotencyKey: string;
}
export interface ChargeResult {
  status: "pending" | "succeeded" | "failed";
  gatewayRef: string;
  redirectUrl?: string;
  sandbox: boolean;
}
/** Checkout attribution recovered from the gateway payload's metadata (Stripe: session metadata). */
export interface WebhookAttribution {
  learnerId?: string;
  tenantId?: string;
  planId?: string;
  selectedSubjects?: string[];
}

export interface WebhookEvent {
  gatewayRef: string;
  status: "succeeded" | "failed";
  /** Present when the gateway payload carried checkout metadata (see parseStripeEvent). */
  attribution?: WebhookAttribution;
}

export interface RefundInput {
  gatewayRef: string;
  amountCents: number;
  currency: string;
  idempotencyKey: string;
}
export interface RefundResult {
  status: "succeeded" | "pending" | "failed";
  sandbox: boolean;
}

export interface PaymentGateway {
  readonly name: string; // stripe | razorpay | mpesa
  charge(input: ChargeInput): Promise<ChargeResult>;
  /**
   * Refund a settled charge (AIVO Pad refundable deposits). Live only for
   * Stripe (REST refund keyed on the PaymentIntent); Razorpay/M-Pesa ride the
   * same sandbox seam as their charge paths until live credentials + flows
   * land. Never claims success it didn't perform: no creds in production →
   * failed.
   */
  refund(input: RefundInput): Promise<RefundResult>;
  /** Verify a webhook signature and parse it. Returns null if the signature is invalid. */
  verifyWebhook(rawBody: string, signature: string): WebhookEvent | null;
}

/** Constant-time hex-digest comparison. */
function timingSafeEqualHex(expectedHex: string, actualHex: string): boolean {
  const a = Buffer.from(expectedHex);
  const b = Buffer.from(actualHex);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Constant-time HMAC-SHA256 verification (real). Used by the non-Stripe gateways whose signature
 *  header is a bare hex HMAC over the raw body. */
function verifyHmac(rawBody: string, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeEqualHex(expected, signature);
}

/** Max age (seconds) a Stripe webhook timestamp may lag before we reject it as a replay. */
const STRIPE_TIMESTAMP_TOLERANCE_SEC = 300;

/**
 * Verify a real Stripe `Stripe-Signature` header:
 *   `t=<unix-ts>,v1=<hex-hmac>[,v1=<hex-hmac>...]`
 * The signed payload is `${t}.${rawBody}`, HMAC-SHA256 with the endpoint secret.
 * We accept if ANY v1 scheme matches (Stripe may send several during secret rotation)
 * AND the timestamp is within tolerance (anti-replay). See Stripe's construct_event.
 */
function verifyStripeSignature(rawBody: string, header: string, secret: string, nowSec: number = Math.floor(Date.now() / 1000)): boolean {
  if (!header) return false;
  let timestamp: number | null = null;
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t") {
      const n = Number(value);
      if (Number.isFinite(n)) timestamp = n;
    } else if (key === "v1") {
      v1.push(value);
    }
  }
  if (timestamp === null || v1.length === 0) return false;
  if (Math.abs(nowSec - timestamp) > STRIPE_TIMESTAMP_TOLERANCE_SEC) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return v1.some((sig) => timingSafeEqualHex(expected, sig));
}

/**
 * Shared webhook parser. FAIL-CLOSED: if the signing secret is unset we reject in production
 * (returns null) and only trust the payload in non-production (sandbox/dev). When the secret IS
 * set, the signature must verify (Stripe scheme for Stripe, bare hex HMAC otherwise).
 */
function parseWebhook(
  rawBody: string,
  signature: string,
  secret: string | undefined,
  opts: { stripe?: boolean } = {},
): WebhookEvent | null {
  if (secret) {
    const verified = opts.stripe
      ? verifyStripeSignature(rawBody, signature, secret)
      : verifyHmac(rawBody, signature, secret);
    if (!verified) return null;
  } else if (!sandboxAllowed()) {
    // Fail closed: an unsigned webhook must never be trusted in production.
    console.error("[billing] webhook rejected: signing secret is not configured in production");
    return null;
  }
  try {
    const o = JSON.parse(rawBody) as Record<string, unknown>;
    // Real Stripe events (checkout.session.completed, invoice.*, ...) carry a
    // top-level `type` + `data.object`, NOT our custom {gatewayRef,status}
    // shape. Map the relevant ones onto a WebhookEvent so the BFF checkout
    // fallback (F-34) actually reconciles its payment_intent — the old parser
    // returned null for every real Stripe payload, so a paid subscription never
    // moved past "pending".
    if (opts.stripe && typeof o.type === "string" && o.data && typeof o.data === "object") {
      return parseStripeEvent(o.type, (o.data as { object?: Record<string, unknown> }).object ?? {});
    }
    const gatewayRef = (o.gatewayRef as string) ?? (o.ref as string) ?? "";
    const status = o.status === "succeeded" || o.status === "failed" ? (o.status as "succeeded" | "failed") : null;
    if (!gatewayRef || !status) return null;
    return { gatewayRef, status };
  } catch {
    return null;
  }
}

/**
 * Map a real Stripe event onto our WebhookEvent. The BFF checkout fallback keys
 * its payment_intent on the Checkout Session id (gatewayRef = session.id), so we
 * correlate on `checkout.session.*`. Renewal/cancellation invoice+subscription
 * events don't carry that session id and are handled by billing-svc in the
 * primary topology, so here they're safely ignored (return null → 400, Stripe
 * retries are harmless no-ops against an unknown intent).
 */
function parseStripeEvent(type: string, object: Record<string, unknown>): WebhookEvent | null {
  const sessionId = typeof object.id === "string" ? object.id : "";
  const attribution = parseStripeAttribution(object);
  switch (type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      // Only treat as paid once Stripe reports the payment settled. ("no_payment_required" is the
      // card-collected trial start — that IS a live subscription and must activate the plan.)
      if (object.payment_status === "unpaid") return null;
      return sessionId ? { gatewayRef: sessionId, status: "succeeded", attribution } : null;
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed":
      return sessionId ? { gatewayRef: sessionId, status: "failed", attribution } : null;
    // PaymentIntent-keyed charges (AIVO Pad deposits store gatewayRef = pi_…):
    // map the intent lifecycle so their webhook route can reconcile too.
    case "payment_intent.succeeded":
      return sessionId ? { gatewayRef: sessionId, status: "succeeded", attribution } : null;
    case "payment_intent.payment_failed":
    case "payment_intent.canceled":
      return sessionId ? { gatewayRef: sessionId, status: "failed", attribution } : null;
    default:
      return null;
  }
}

/**
 * Recover the checkout attribution the BFF fallback stamped on the Checkout Session. Reads BOTH the
 * canonical billing-svc keys (aivo_learner_id / aivo_tenant_id / aivo_plan_id /
 * aivo_selected_subjects — see services/billing-svc/src/lib/stripe.ts) and the legacy web-fallback
 * keys (learnerId / tenantId / planId / selectedSubjects), so either producer attributes correctly.
 */
function parseStripeAttribution(object: Record<string, unknown>): WebhookAttribution | undefined {
  const metadata = (object.metadata ?? null) as Record<string, unknown> | null;
  if (!metadata || typeof metadata !== "object") return undefined;
  const str = (k: string): string | undefined => {
    const v = metadata[k];
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const learnerId = str("aivo_learner_id") ?? str("learnerId");
  const tenantId = str("aivo_tenant_id") ?? str("tenantId");
  const planId = str("aivo_plan_id") ?? str("planId");
  const subjectsRaw = str("aivo_selected_subjects") ?? str("selectedSubjects");
  const selectedSubjects = subjectsRaw
    ? subjectsRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : undefined;
  if (!learnerId && !tenantId && !planId && !selectedSubjects) return undefined;
  return { learnerId, tenantId, planId, selectedSubjects };
}

const optionalImport = new Function("specifier", "return import(specifier);") as (s: string) => Promise<unknown>;

function sandboxRef(name: string): string {
  return `sbx_${name}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Sandbox is allowed only outside of production. Production must use live gateway credentials. */
function sandboxAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

/**
 * Stripe — immediate card charge. Real when STRIPE_SECRET_KEY is set (optional `stripe` dep), else a
 * deterministic sandbox "succeeded".
 */
class StripeGateway implements PaymentGateway {
  readonly name = "stripe";
  async charge(input: ChargeInput): Promise<ChargeResult> {
    const key = process.env.STRIPE_SECRET_KEY;
    if (key) {
      try {
        const mod = (await optionalImport("stripe")) as { default: new (k: string) => { paymentIntents: { create(args: Record<string, unknown>, opts: Record<string, unknown>): Promise<{ id: string; status: string }> } } };
        const Stripe = mod.default;
        const client = new Stripe(key);
        const pi = await client.paymentIntents.create(
          { amount: input.amountCents, currency: input.currency.toLowerCase(), metadata: { plan: input.plan, intentId: input.intentId } },
          { idempotencyKey: input.idempotencyKey },
        );
        return { status: pi.status === "succeeded" ? "succeeded" : "pending", gatewayRef: pi.id, sandbox: false };
      } catch (err) {
        console.error("[billing] stripe charge failed:", err);
        if (!sandboxAllowed()) {
          return { status: "failed", gatewayRef: `failed_${Date.now().toString(36)}`, sandbox: false };
        }
      }
    } else if (!sandboxAllowed()) {
      throw new Error("STRIPE_SECRET_KEY is required in production");
    }
    return { status: "succeeded", gatewayRef: sandboxRef("stripe"), sandbox: true };
  }
  async refund(input: RefundInput): Promise<RefundResult> {
    const key = process.env.STRIPE_SECRET_KEY;
    if (key) {
      try {
        const mod = (await optionalImport("stripe")) as { default: new (k: string) => { refunds: { create(args: Record<string, unknown>, opts: Record<string, unknown>): Promise<{ status: string | null }> } } };
        const client = new mod.default(key);
        const r = await client.refunds.create(
          { payment_intent: input.gatewayRef, amount: input.amountCents },
          { idempotencyKey: input.idempotencyKey },
        );
        return { status: r.status === "succeeded" ? "succeeded" : r.status === "failed" ? "failed" : "pending", sandbox: false };
      } catch (err) {
        console.error("[billing] stripe refund failed:", err);
        if (!sandboxAllowed()) return { status: "failed", sandbox: false };
      }
    } else if (!sandboxAllowed()) {
      return { status: "failed", sandbox: false };
    }
    return { status: "succeeded", sandbox: true };
  }
  verifyWebhook(rawBody: string, signature: string): WebhookEvent | null {
    // Stripe sends `Stripe-Signature: t=<ts>,v1=<hex>` (HMAC over `t.body`), not a bare hex HMAC.
    return parseWebhook(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET, { stripe: true });
  }
}

/** Razorpay — UPI/NetBanking/NACH; charge returns pending + a redirect to the hosted checkout. */
class RazorpayGateway implements PaymentGateway {
  readonly name = "razorpay";
  async charge(input: ChargeInput): Promise<ChargeResult> {
    if (!process.env.RAZORPAY_KEY_ID && !sandboxAllowed()) {
      throw new Error("RAZORPAY_KEY_ID is required in production");
    }
    const ref = process.env.RAZORPAY_KEY_ID ? `order_${input.idempotencyKey.slice(0, 18)}` : sandboxRef("razorpay");
    return { status: "pending", gatewayRef: ref, redirectUrl: `https://checkout.razorpay.com/v1/checkout.js#${ref}`, sandbox: !process.env.RAZORPAY_KEY_ID };
  }
  async refund(input: RefundInput): Promise<RefundResult> {
    void input;
    if (!process.env.RAZORPAY_KEY_ID) {
      return sandboxAllowed() ? { status: "succeeded", sandbox: true } : { status: "failed", sandbox: false };
    }
    // Live Razorpay refunds ride the same deferred seam as its charge flow.
    return { status: "pending", sandbox: false };
  }
  verifyWebhook(rawBody: string, signature: string): WebhookEvent | null {
    return parseWebhook(rawBody, signature, process.env.RAZORPAY_WEBHOOK_SECRET);
  }
}

/** M-Pesa (Safaricom Daraja) — STK push to the payer's phone; confirmation arrives via callback. */
class MpesaGateway implements PaymentGateway {
  readonly name = "mpesa";
  async charge(input: ChargeInput): Promise<ChargeResult> {
    if (!process.env.MPESA_CONSUMER_KEY && !sandboxAllowed()) {
      throw new Error("MPESA_CONSUMER_KEY is required in production");
    }
    const ref = process.env.MPESA_CONSUMER_KEY ? `ws_CO_${input.idempotencyKey.slice(0, 16)}` : sandboxRef("mpesa");
    return { status: "pending", gatewayRef: ref, sandbox: !process.env.MPESA_CONSUMER_KEY };
  }
  async refund(input: RefundInput): Promise<RefundResult> {
    void input;
    if (!process.env.MPESA_CONSUMER_KEY) {
      return sandboxAllowed() ? { status: "succeeded", sandbox: true } : { status: "failed", sandbox: false };
    }
    // Live Daraja B2C reversals ride the same deferred seam as the STK charge.
    return { status: "pending", sandbox: false };
  }
  verifyWebhook(rawBody: string, signature: string): WebhookEvent | null {
    return parseWebhook(rawBody, signature, process.env.MPESA_WEBHOOK_SECRET);
  }
}

const STRIPE = new StripeGateway();
const REGISTRY: Record<string, PaymentGateway> = {
  stripe: STRIPE,
  razorpay: new RazorpayGateway(),
  mpesa: new MpesaGateway(),
};

/** Country → gateway (the real ported factory). Defaults to Stripe. */
export function gatewayForCountry(country: string): PaymentGateway {
  const byCountry: Record<string, string> = { us: "stripe", in: "razorpay", ke: "mpesa" };
  return REGISTRY[byCountry[country] ?? "stripe"];
}

export function gatewayByName(name: string): PaymentGateway | null {
  return REGISTRY[name] ?? null;
}
