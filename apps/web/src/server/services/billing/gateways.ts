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
/**
 * Outcome of one refund call. `unknown` means the provider may or may not have
 * acted (timeout, connection reset, 5xx): it is NOT a failure and must be
 * reconciled via `lookupRefund` / a same-key retry before anything is claimed.
 */
export interface RefundResult {
  status: "succeeded" | "pending" | "failed" | "unknown";
  sandbox: boolean;
  /** Provider refund id (Stripe `re_…`) when the provider returned one. */
  providerRefundId?: string;
  /** Machine-readable reason for `failed` / `unknown` (never raw provider text with PII). */
  failureReason?: string;
}

export interface RefundLookupInput {
  gatewayRef: string;
  /** The idempotency key the refund was requested with (matches refund metadata when present). */
  idempotencyKey: string;
}
/**
 * Provider truth about refunds for one payment. `not_found` is authoritative
 * (the provider holds no refund for the payment); `unknown` means the lookup
 * itself could not complete; `unsupported` means this adapter cannot look
 * refunds up, so callers must leave the operation reconciling.
 */
export interface RefundLookupResult {
  status: "succeeded" | "pending" | "failed" | "not_found" | "unknown" | "unsupported";
  sandbox: boolean;
  providerRefundId?: string;
  failureReason?: string;
}

export interface PaymentGateway {
  readonly name: string; // stripe | razorpay | mpesa
  charge(input: ChargeInput): Promise<ChargeResult>;
  /**
   * Refund a settled charge (AIVO Pad refundable deposits). Live only for
   * Stripe (REST refund keyed on the PaymentIntent); Razorpay/M-Pesa refund
   * only in the dev sandbox and report `failed: provider_refund_unsupported`
   * when live credentials are set, because no live refund call exists yet.
   * Never claims success it didn't perform: no creds in production → failed;
   * an ambiguous provider error → `unknown`, never `failed` or `succeeded`.
   */
  refund(input: RefundInput): Promise<RefundResult>;
  /** Provider truth for reconciliation. Read-only: never moves money. */
  lookupRefund(input: RefundLookupInput): Promise<RefundLookupResult>;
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

/** Minimal structural type for the optional `stripe` dependency's refund API. */
interface StripeRefund {
  id: string;
  status: string | null;
  metadata?: Record<string, string> | null;
}
interface StripeRefundClient {
  refunds: {
    create(args: Record<string, unknown>, opts: Record<string, unknown>): Promise<StripeRefund>;
    list(args: Record<string, unknown>): Promise<{ data: StripeRefund[] }>;
  };
}

/** Stripe refund.status → our result. `requires_action` waits on the customer, so it is pending. */
export function mapStripeRefundStatus(status: string | null): Pick<RefundResult, "status" | "failureReason"> {
  if (status === "succeeded") return { status: "succeeded" };
  if (status === "failed") return { status: "failed", failureReason: "provider_refund_failed" };
  if (status === "canceled") return { status: "failed", failureReason: "provider_refund_canceled" };
  return { status: "pending" };
}

/**
 * Classify a thrown Stripe error. Only errors where Stripe definitively refused
 * the request are `failed`; transport/5xx/rate-limit errors and anything
 * unrecognised are `unknown` because the refund may have been created.
 * `charge_already_refunded` is `unknown` too: money DID move, and the lookup
 * will find the refund to confirm it.
 */
export function classifyStripeRefundError(err: unknown): Pick<RefundResult, "status" | "failureReason"> {
  const e = (err ?? {}) as { type?: string; code?: string };
  if (e.code === "charge_already_refunded") return { status: "unknown", failureReason: "provider_reports_already_refunded" };
  if (e.type === "StripeInvalidRequestError" || e.type === "StripeCardError" || e.type === "StripePermissionError" || e.type === "StripeAuthenticationError") {
    return { status: "failed", failureReason: e.code ? `provider_rejected:${e.code}` : "provider_rejected" };
  }
  return { status: "unknown", failureReason: "provider_outcome_unknown" };
}

/**
 * Reduce a payment's Stripe refunds to one truth. A full-deposit refund is the
 * only refund we create, so any succeeded refund settles it; refunds carrying
 * our key are preferred for the reported id.
 */
export function summarizeStripeRefunds(refunds: StripeRefund[], idempotencyKey: string): Omit<RefundLookupResult, "sandbox"> {
  if (refunds.length === 0) return { status: "not_found" };
  const ours = refunds.filter((r) => r.metadata?.aivo_refund_key === idempotencyKey);
  const pool = ours.length > 0 ? ours : refunds;
  const succeeded = pool.find((r) => r.status === "succeeded") ?? refunds.find((r) => r.status === "succeeded");
  if (succeeded) return { status: "succeeded", providerRefundId: succeeded.id };
  const pending = pool.find((r) => r.status === "pending" || r.status === "requires_action");
  if (pending) return { status: "pending", providerRefundId: pending.id };
  const failed = pool[0];
  return { status: "failed", providerRefundId: failed.id, failureReason: `provider_refund_${failed.status ?? "failed"}` };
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
        const mod = (await optionalImport("stripe")) as { default: new (k: string) => StripeRefundClient };
        const client = new mod.default(key);
        const r = await client.refunds.create(
          {
            payment_intent: input.gatewayRef,
            amount: input.amountCents,
            metadata: { aivo_refund_key: input.idempotencyKey },
          },
          { idempotencyKey: input.idempotencyKey },
        );
        return { ...mapStripeRefundStatus(r.status), providerRefundId: r.id, sandbox: false };
      } catch (err) {
        // A configured key never falls back to the sandbox: that would report
        // a refund nobody performed. Classify the error instead.
        console.error("[billing] stripe refund failed:", (err as { type?: string; code?: string })?.type, (err as { code?: string })?.code);
        return { ...classifyStripeRefundError(err), sandbox: false };
      }
    } else if (!sandboxAllowed()) {
      return { status: "failed", sandbox: false, failureReason: "provider_unconfigured" };
    }
    return { status: "succeeded", sandbox: true, providerRefundId: `sbx_re_${input.idempotencyKey}` };
  }
  async lookupRefund(input: RefundLookupInput): Promise<RefundLookupResult> {
    const key = process.env.STRIPE_SECRET_KEY;
    if (key) {
      try {
        const mod = (await optionalImport("stripe")) as { default: new (k: string) => StripeRefundClient };
        const client = new mod.default(key);
        const list = await client.refunds.list({ payment_intent: input.gatewayRef, limit: 100 });
        return { ...summarizeStripeRefunds(list.data ?? [], input.idempotencyKey), sandbox: false };
      } catch (err) {
        console.error("[billing] stripe refund lookup failed:", (err as { type?: string })?.type);
        return { status: "unknown", sandbox: false, failureReason: "provider_lookup_unavailable" };
      }
    }
    if (!sandboxAllowed()) return { status: "unknown", sandbox: false, failureReason: "provider_unconfigured" };
    // The sandbox keeps no refund ledger; a same-key sandbox refund is deterministic.
    return { status: "not_found", sandbox: true };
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
    if (process.env.RAZORPAY_KEY_ID) {
      // BE-08: no live Razorpay Orders API call exists. The old code fabricated `order_<key>` and
      // returned `pending` with a redirect, so a family was sent to pay against an order Razorpay
      // never created. Fail closed until a real order call is implemented and certified.
      throw new Error("Razorpay live order creation is not implemented; this rail is unavailable");
    }
    const ref = sandboxRef("razorpay");
    return { status: "pending", gatewayRef: ref, redirectUrl: `https://checkout.razorpay.com/v1/checkout.js#${ref}`, sandbox: true };
  }
  async refund(input: RefundInput): Promise<RefundResult> {
    if (!process.env.RAZORPAY_KEY_ID) {
      return sandboxAllowed()
        ? { status: "succeeded", sandbox: true, providerRefundId: `sbx_rfnd_${input.idempotencyKey}` }
        : { status: "failed", sandbox: false, failureReason: "provider_unconfigured" };
    }
    // No live Razorpay refund call exists yet. Reporting `pending` here would
    // claim a refund was submitted when nothing was sent, so block truthfully.
    return { status: "failed", sandbox: false, failureReason: "provider_refund_unsupported" };
  }
  async lookupRefund(_input: RefundLookupInput): Promise<RefundLookupResult> {
    if (!process.env.RAZORPAY_KEY_ID && sandboxAllowed()) return { status: "not_found", sandbox: true };
    return { status: "unsupported", sandbox: false, failureReason: "provider_lookup_unsupported" };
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
    if (process.env.MPESA_CONSUMER_KEY) {
      // BE-08: no live Daraja STK push call exists. The old code fabricated a `ws_CO_…` checkout id
      // and returned `pending`, so no prompt ever reached the payer's phone. Fail closed.
      throw new Error("M-Pesa live STK push is not implemented; this rail is unavailable");
    }
    return { status: "pending", gatewayRef: sandboxRef("mpesa"), sandbox: true };
  }
  async refund(input: RefundInput): Promise<RefundResult> {
    if (!process.env.MPESA_CONSUMER_KEY) {
      return sandboxAllowed()
        ? { status: "succeeded", sandbox: true, providerRefundId: `sbx_rev_${input.idempotencyKey}` }
        : { status: "failed", sandbox: false, failureReason: "provider_unconfigured" };
    }
    // No live Daraja reversal call exists yet; block truthfully (see Razorpay).
    return { status: "failed", sandbox: false, failureReason: "provider_refund_unsupported" };
  }
  async lookupRefund(_input: RefundLookupInput): Promise<RefundLookupResult> {
    if (!process.env.MPESA_CONSUMER_KEY && sandboxAllowed()) return { status: "not_found", sandbox: true };
    return { status: "unsupported", sandbox: false, failureReason: "provider_lookup_unsupported" };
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
