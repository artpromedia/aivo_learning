/**
 * StoreKit in-app purchase adapter (PR3-P1-03).
 *
 * A thin, typed wrapper over `react-native-iap`. The native module is loaded
 * through a GUARDED dynamic require (same pattern as push.ts): non-iOS
 * platforms, Expo Go and the web bundle never crash — they get a typed
 * `unavailable` result instead. Every method returns a discriminated result
 * so callers branch instead of try/catching.
 *
 * The signed transaction we return (StoreKit 2 `jwsRepresentationIos`) is what
 * billing-svc verifies server-side against Apple's cert chain; the client
 * never decides entitlement — it only relays the JWS.
 */
import { Platform } from "react-native";

export interface IapProduct {
  sku: string;
  /** Localized price string from StoreKit (e.g. "$9.99"). */
  localizedPrice: string;
  title: string;
  description: string;
}

export type IapResult<T> = { ok: true; value: T } | { ok: false; error: string; code?: string };

/** A verified-by-Apple, server-verifiable signed transaction + its product. */
export interface SignedPurchase {
  productId: string;
  signedTransaction: string;
}

function loadIap(): any | null {
  if (Platform.OS !== "ios") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require("react-native-iap");
  } catch {
    return null;
  }
}

let connected = false;

async function ensureConnection(iap: any): Promise<IapResult<true>> {
  if (connected) return { ok: true, value: true };
  try {
    await iap.initConnection();
    connected = true;
    return { ok: true, value: true };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Could not connect to the App Store.", code: "IAP_CONNECT_FAILED" };
  }
}

/** True on a platform/build where StoreKit purchases can run. */
export function iapSupported(): boolean {
  return loadIap() !== null;
}

/** Fetch localized product metadata for the given App Store product ids. */
export async function getProducts(skus: string[]): Promise<IapResult<IapProduct[]>> {
  const iap = loadIap();
  if (!iap) return { ok: false, error: "In-app purchases are only available on iOS.", code: "IAP_UNSUPPORTED" };
  const conn = await ensureConnection(iap);
  if (!conn.ok) return conn;
  try {
    // react-native-iap ≥12 uses getSubscriptions for auto-renewable products.
    const raw = (await (iap.getSubscriptions?.({ skus }) ?? iap.getProducts?.({ skus }))) ?? [];
    const products: IapProduct[] = raw.map((p: any) => ({
      sku: p.productId ?? p.sku,
      localizedPrice: p.localizedPrice ?? p.displayPrice ?? p.price ?? "",
      title: p.title ?? p.displayName ?? p.productId ?? "",
      description: p.description ?? "",
    }));
    return { ok: true, value: products };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Could not load App Store products.", code: "IAP_PRODUCTS_FAILED" };
  }
}

/** Extract the StoreKit 2 signed transaction (JWS) from a purchase object. */
function signedFrom(purchase: any): SignedPurchase | null {
  const signedTransaction = purchase?.jwsRepresentationIos ?? purchase?.transactionReceipt;
  const productId = purchase?.productId ?? purchase?.sku;
  if (!signedTransaction || !productId) return null;
  return { productId, signedTransaction };
}

/**
 * Request a subscription purchase. Resolves with the signed transaction on a
 * successful StoreKit purchase; the caller posts it to billing-svc for
 * server verification BEFORE finishing the transaction.
 */
export async function requestPurchase(sku: string): Promise<IapResult<SignedPurchase>> {
  const iap = loadIap();
  if (!iap) return { ok: false, error: "In-app purchases are only available on iOS.", code: "IAP_UNSUPPORTED" };
  const conn = await ensureConnection(iap);
  if (!conn.ok) return conn;
  try {
    const result = await (iap.requestSubscription?.({ sku }) ?? iap.requestPurchase?.({ sku }));
    const purchase = Array.isArray(result) ? result[0] : result;
    const signed = signedFrom(purchase);
    if (!signed) return { ok: false, error: "The App Store returned no signed transaction.", code: "IAP_NO_TRANSACTION" };
    // Keep the raw purchase so the caller can finishTransaction after the
    // server confirms; stash it on the return via a side channel is avoided —
    // callers call finishTransaction(signed.productId) which re-resolves.
    (signed as any)._raw = purchase;
    return { ok: true, value: signed };
  } catch (e: any) {
    const userCancelled = e?.code === "E_USER_CANCELLED" || /cancel/i.test(e?.message ?? "");
    return {
      ok: false,
      error: userCancelled ? "Purchase cancelled." : e?.message ?? "The purchase could not be completed.",
      code: userCancelled ? "IAP_CANCELLED" : "IAP_PURCHASE_FAILED",
    };
  }
}

/** Fetch signed transactions for restore (server verifies + re-applies each). */
export async function restorePurchases(): Promise<IapResult<SignedPurchase[]>> {
  const iap = loadIap();
  if (!iap) return { ok: false, error: "In-app purchases are only available on iOS.", code: "IAP_UNSUPPORTED" };
  const conn = await ensureConnection(iap);
  if (!conn.ok) return conn;
  try {
    const purchases = (await iap.getAvailablePurchases?.()) ?? [];
    const signed = purchases.map(signedFrom).filter((s: SignedPurchase | null): s is SignedPurchase => s !== null);
    return { ok: true, value: signed };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Could not restore purchases.", code: "IAP_RESTORE_FAILED" };
  }
}

/** Acknowledge a transaction to StoreKit AFTER the server confirms it. */
export async function finishTransaction(purchase: SignedPurchase): Promise<void> {
  const iap = loadIap();
  if (!iap) return;
  try {
    const raw = (purchase as any)._raw ?? purchase;
    await iap.finishTransaction?.({ purchase: raw, isConsumable: false });
  } catch {
    /* best-effort ack; the server ledger is the source of truth */
  }
}
