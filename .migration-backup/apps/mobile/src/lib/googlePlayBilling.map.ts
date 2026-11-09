/**
 * Pure mapping layer for the Google Play Billing rail — NO react-native or
 * react-native-iap imports, so the node:test suite can exercise the result
 * mapping directly (src/__tests__/google-play-billing.test.ts).
 *
 * Shapes follow react-native-iap 15.6.2 (openiap / Play Billing Library 9.x):
 *   - ProductSubscriptionAndroid: { id, title, displayPrice,
 *       subscriptionOfferDetailsAndroid: [{ basePlanId, offerId, offerToken,
 *         pricingPhases: { pricingPhaseList: [{ formattedPrice, ... }] } }] }
 *   - PurchaseAndroid: { productId, purchaseToken, purchaseState:
 *       'pending'|'purchased'|'unknown', transactionId (the Play orderId), ... }
 * verified against node_modules/react-native-iap/src/types.ts.
 */
import type { PlayOffer, PlayPurchase, PlaySubscriptionProduct } from "./googlePlayBilling.types";

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

function offerFrom(value: unknown): PlayOffer | null {
  const raw = record(value);
  const offerToken = typeof raw?.offerToken === "string" ? raw.offerToken : null;
  const basePlanId = typeof raw?.basePlanId === "string" ? raw.basePlanId : null;
  if (!offerToken || !basePlanId) return null;
  const pricingPhases = record(raw.pricingPhases);
  const phases: unknown[] = Array.isArray(pricingPhases.pricingPhaseList)
    ? pricingPhases.pricingPhaseList
    : [];
  const first = record(phases[0]);
  const last = record(phases[phases.length - 1]);
  const firstPrice = typeof first?.formattedPrice === "string" ? first.formattedPrice : "";
  const lastPrice = typeof last?.formattedPrice === "string" ? last.formattedPrice : firstPrice;
  const offerId = typeof raw?.offerId === "string" && raw.offerId ? raw.offerId : null;
  return {
    offerToken,
    basePlanId,
    offerId,
    localizedPrice: firstPrice,
    recurringPrice: lastPrice,
    isIntroOffer: offerId !== null || phases.length > 1,
  };
}

/** Map fetchProducts({type:"subs"}) results onto the rail's product shape. */
export function mapPlaySubscriptionProducts(raw: unknown[]): PlaySubscriptionProduct[] {
  const products: PlaySubscriptionProduct[] = [];
  for (const value of raw ?? []) {
    const item = record(value);
    const sku = typeof item?.id === "string" ? item.id : null;
    if (!sku) continue;
    const offers = (Array.isArray(item?.subscriptionOfferDetailsAndroid)
      ? item.subscriptionOfferDetailsAndroid
      : []
    )
      .map(offerFrom)
      .filter((offer: PlayOffer | null): offer is PlayOffer => offer !== null);
    // The plain base-plan offer (no offerId) carries the undiscounted store
    // price; displayPrice is the library's cross-platform fallback.
    const baseOffer = offers.find((offer: PlayOffer) => offer.offerId === null) ?? offers[0] ?? null;
    products.push({
      sku,
      title: typeof item?.title === "string" ? item.title : sku,
      localizedPrice:
        baseOffer?.recurringPrice ||
        (typeof item?.displayPrice === "string" ? item.displayPrice : ""),
      offers,
    });
  }
  return products;
}

/**
 * Pick the offer to purchase for a product: the intro offer on the target
 * base plan when Play says this user is eligible for one (Play only returns
 * offers the user may buy), else the plain base-plan offer, else the first.
 */
export function defaultOfferFor(
  product: PlaySubscriptionProduct,
  basePlanId?: string,
): PlayOffer | null {
  const inPlan = basePlanId
    ? product.offers.filter((offer) => offer.basePlanId === basePlanId)
    : product.offers;
  const pool = inPlan.length > 0 ? inPlan : product.offers;
  return pool.find((offer) => offer.offerId !== null) ?? pool[0] ?? null;
}

/**
 * Map a native purchase event onto the server-verifiable handle. Returns null
 * when Play returned nothing a server could verify (no purchaseToken).
 */
export function mapPlayPurchase(value: unknown): PlayPurchase | null {
  const raw = record(value);
  const purchaseToken = typeof raw?.purchaseToken === "string" ? raw.purchaseToken : null;
  const productId = typeof raw?.productId === "string" ? raw.productId : null;
  if (!purchaseToken || !productId) return null;
  return {
    productId,
    purchaseToken,
    // Play's order reference rides transactionId in the unified v15 shape.
    orderId: typeof raw?.transactionId === "string" ? raw.transactionId : null,
  };
}

/** Play purchase lifecycle (react-native-iap 15.6.2 PurchaseState literals). */
export function isPendingPurchase(raw: unknown): boolean {
  return record(raw).purchaseState === "pending";
}

export function isPurchasedPurchase(raw: unknown): boolean {
  return record(raw).purchaseState === "purchased";
}

/** User-cancelled detection matching the library's ErrorCode ('user-cancelled'). */
export function isPlayCancelled(error: unknown): boolean {
  const value = error as { message?: unknown; code?: unknown } | null;
  const code = String(value?.code ?? "").toLowerCase();
  const message = String(value?.message ?? "").toLowerCase();
  return (
    code === "user-cancelled" ||
    code === "e_user_cancelled" ||
    code === "iap_cancelled" ||
    message.includes("cancel")
  );
}
