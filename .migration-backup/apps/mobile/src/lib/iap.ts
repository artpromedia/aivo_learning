/**
 * Non-iOS billing adapter.
 *
 * StoreKit is an iOS capability. Android and web use the platform's complete
 * Stripe checkout path, so this module reports the capability boundary
 * explicitly and never imports native StoreKit/Nitro code into those bundles.
 */
import type { IapProduct, IapResult, SignedPurchase } from "./iap.types";

export type { IapProduct, IapResult, SignedPurchase } from "./iap.types";

const unsupported = <T>(): IapResult<T> => ({
  ok: false,
  error: "App Store purchases are only available in the iOS app.",
  code: "IAP_UNSUPPORTED",
});

export function iapSupported(): boolean {
  return false;
}

export async function getProducts(_skus: string[]): Promise<IapResult<IapProduct[]>> {
  return unsupported();
}

export async function requestPurchase(_sku: string): Promise<IapResult<SignedPurchase>> {
  return unsupported();
}

export async function restorePurchases(): Promise<IapResult<SignedPurchase[]>> {
  return unsupported();
}

export async function finishTransaction(
  _purchase: SignedPurchase,
): Promise<IapResult<true>> {
  return unsupported();
}

export async function showManageSubscriptions(): Promise<IapResult<true>> {
  return unsupported();
}
