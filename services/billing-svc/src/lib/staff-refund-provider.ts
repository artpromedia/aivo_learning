import type Stripe from "stripe";
import { getStripe } from "./stripe.js";
import { providerState, rejectRefund } from "./staff-refund-policy.js";

const request = { timeout: 5000, maxNetworkRetries: 0 };
const objectId = (v: string | { id: string } | null | undefined) => typeof v === "string" ? v : v?.id;
const pageLimit = 100; // incomplete coverage is a refusal, never a partial exposure total

export interface PaymentObservation {
  charge: string;
  customer: string;
  currency: string;
  captured: number;
  refunded: number;
  disputed: boolean;
}
export interface RefundObservation {
  id: string;
  charge: string;
  currency: string;
  amount: number;
  status: string;
  created: number;
  operation?: string;
}
export interface RefundProvider {
  payment(invoice: string, customer: string, currency: string): Promise<PaymentObservation>;
  recent(customers: string[], from: Date): Promise<RefundObservation[]>;
  findOnCharge(charge: string, operation: string): Promise<RefundObservation | null>;
  create(charge: string, amount: number, operation: string): Promise<RefundObservation>;
  get(ref: string): Promise<RefundObservation>;
}
function observation(r: Stripe.Refund): RefundObservation {
  const charge = objectId(r.charge);
  if (!charge || !r.status || !Number.isSafeInteger(r.amount) || r.amount <= 0)
    return rejectRefund("provider_refund_unverified", 503);
  providerState(r.status);
  return { id: r.id, charge, currency: r.currency.toUpperCase(), amount: r.amount, status: r.status,
    created: r.created, operation: r.metadata?.aivo_staff_refund_id };
}
export const stripeRefundProvider: RefundProvider = {
  async payment(invoiceRef, expectedCustomer, currency) {
    const stripe = getStripe();
    const invoice = await stripe.invoices.retrieve(invoiceRef, {}, request);
    const chargeRef = objectId(invoice.charge);
    if (invoice.status !== "paid" || objectId(invoice.customer) !== expectedCustomer || !chargeRef)
      return rejectRefund("paid_instrument_unverified", 409);
    const charge = await stripe.charges.retrieve(chargeRef, {}, request);
    if (!charge.captured || !charge.paid || charge.status !== "succeeded" ||
        objectId(charge.customer) !== expectedCustomer || objectId(charge.invoice) !== invoiceRef ||
        charge.currency.toUpperCase() !== currency || invoice.currency.toUpperCase() !== currency ||
        charge.livemode !== invoice.livemode || !Number.isSafeInteger(charge.amount_captured) ||
        !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 ||
        charge.amount_captured <= 0 || charge.amount_refunded > charge.amount_captured)
      return rejectRefund("payment_source_mismatch", 409);
    return { charge: charge.id, customer: expectedCustomer, currency, captured: charge.amount_captured,
      refunded: charge.amount_refunded, disputed: charge.disputed };
  },
  async recent(customers, from) {
    const related = new Set(customers);
    const refunds: RefundObservation[] = [];
    let after: string | undefined;
    const stripe = getStripe();
    for (let page = 0; page < pageLimit; page++) {
      const result = await stripe.refunds.list({ created: { gte: Math.floor(from.getTime() / 1000) },
        limit: 100, starting_after: after, expand: ["data.charge"] }, request);
      for (const refund of result.data) {
        const charge = refund.charge;
        if (!charge || typeof charge === "string") return rejectRefund("exposure_incomplete", 503);
        if (related.has(objectId(charge.customer) ?? "")) refunds.push(observation(refund));
      }
      if (!result.has_more) return refunds;
      after = result.data.at(-1)?.id;
      if (!after) break;
    }
    return rejectRefund("exposure_incomplete", 503);
  },
  async findOnCharge(charge, operation) {
    const stripe = getStripe();
    let after: string | undefined;
    for (let page = 0; page < pageLimit; page++) {
      const result = await stripe.refunds.list({ charge, limit: 100, starting_after: after }, request);
      const found = result.data.find(r => r.metadata?.aivo_staff_refund_id === operation);
      if (found) return observation(found);
      if (!result.has_more) return null;
      after = result.data.at(-1)?.id;
      if (!after) break;
    }
    return rejectRefund("provider_history_incomplete", 503);
  },
  async create(charge, amount, operation) {
    const refund = await getStripe().refunds.create({ charge, amount,
      metadata: { aivo_staff_refund_id: operation } },
      { ...request, idempotencyKey: "aivo-staff-refund-" + operation });
    return observation(refund);
  },
  async get(ref) {
    return observation(await getStripe().refunds.retrieve(ref, {}, request));
  },
};
