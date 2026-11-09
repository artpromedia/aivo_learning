import type { IapResult } from "./iap.types";

export type { IapResult } from "./iap.types";

/** One purchasable offer on a Play subscription product. */
export interface PlayOffer {
  /** Token passed to requestPurchase — identifies base plan + offer. */
  offerToken: string;
  basePlanId: string;
  /** Non-null only for discounted/intro offers layered on a base plan. */
  offerId: string | null;
  /** formattedPrice of the FIRST pricing phase (the intro price when discounted). */
  localizedPrice: string;
  /** formattedPrice of the LAST pricing phase (the recurring price). */
  recurringPrice: string;
  /** True when the offer has an intro phase (offerId set or >1 pricing phase). */
  isIntroOffer: boolean;
}

/** A Play subscription product with its store-localized pricing. */
export interface PlaySubscriptionProduct {
  sku: string;
  title: string;
  /** Store price of the plain base-plan offer (formattedPrice) — never a catalog price. */
  localizedPrice: string;
  offers: PlayOffer[];
}

/**
 * A Play purchase handle the SERVER can verify. The purchaseToken is the only
 * thing billing-svc needs (Play Developer API lookup); the raw native
 * purchase stays module-local — the client never acknowledges (the server
 * acks itself after verification).
 */
export interface PlayPurchase {
  productId: string;
  purchaseToken: string;
  orderId?: string | null;
}

/**
 * Proration for plan changes — the exact react-native-iap 15.6.2
 * SubscriptionReplacementModeAndroid literals we use (design F6):
 * upgrades charge the prorated difference now; downgrades defer to renewal.
 */
export type PlayReplacementMode = "charge-prorated-price" | "deferred";

export interface PlaySubscriptionUpdate {
  sku: string;
  offerToken: string;
  /** Product id of the subscription being replaced. */
  oldSku: string;
  /** purchaseToken of the subscription being replaced. */
  oldPurchaseToken: string;
  mode: PlayReplacementMode;
}

export type PlayResult<T> = IapResult<T>;
