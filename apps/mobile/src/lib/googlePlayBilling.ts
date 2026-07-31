/**
 * Non-Android Google Play Billing adapter (mirror of the lib/iap.ts pattern).
 *
 * Play Billing is an Android capability. iOS uses StoreKit (lib/iap.ios.ts)
 * and the web uses Stripe Checkout, so this module reports the capability
 * boundary explicitly and never imports the native billing module into those
 * bundles. Metro picks googlePlayBilling.android.ts on Android via the
 * platform suffix.
 */
import type {
  IapResult,
  PlayPurchase,
  PlaySubscriptionProduct,
  PlaySubscriptionUpdate,
} from "./googlePlayBilling.types";

export type {
  IapResult,
  PlayOffer,
  PlayPurchase,
  PlayReplacementMode,
  PlaySubscriptionProduct,
  PlaySubscriptionUpdate,
} from "./googlePlayBilling.types";
export { defaultOfferFor } from "./googlePlayBilling.map";

const unsupported = <T>(): IapResult<T> => ({
  ok: false,
  error: "Google Play purchases are only available in the Android app.",
  code: "IAP_UNSUPPORTED",
});

export function playBillingSupported(): boolean {
  return false;
}

export async function getSubscriptionOffers(
  _skus: string[],
): Promise<IapResult<PlaySubscriptionProduct[]>> {
  return unsupported();
}

export async function launchPurchase(
  _sku: string,
  _offerToken?: string,
): Promise<IapResult<PlayPurchase>> {
  return unsupported();
}

export async function queryPurchases(): Promise<IapResult<PlayPurchase[]>> {
  return unsupported();
}

export async function launchSubscriptionUpdate(
  _update: PlaySubscriptionUpdate,
): Promise<IapResult<PlayPurchase>> {
  return unsupported();
}

export async function openPlaySubscriptions(_sku?: string): Promise<IapResult<true>> {
  return unsupported();
}
