/**
 * Android Google Play Billing adapter for react-native-iap 15.6.2
 * (openiap-google / Play Billing Library 9.x) — mirror of lib/iap.ios.ts.
 *
 * Contract (design F5/F6, server rail = billing-svc routes/google-play.ts):
 *   - Listeners are registered BEFORE requestPurchase (the library's event
 *     contract: results arrive via purchaseUpdatedListener, never the return
 *     value).
 *   - The purchaseToken is relayed to billing-svc for verification against
 *     the Play Developer API. The CLIENT NEVER ACKNOWLEDGES — the server
 *     acknowledges after it verifies and writes the entitlement, and Play
 *     needs no client-side finish after a server-side acknowledge.
 *   - PENDING purchases (purchaseState "pending" — cash/carrier methods)
 *     resolve as code IAP_PENDING; entitlement lands later via RTDN and the
 *     server's pendingPurchase projection.
 *   - Raw native purchase objects stay module-local (recentPurchases) — only
 *     server-verifiable {productId, purchaseToken, orderId} handles leave.
 */
import { Linking } from "react-native";
import type {
  IapResult,
  PlayPurchase,
  PlaySubscriptionProduct,
  PlaySubscriptionUpdate,
} from "./googlePlayBilling.types";
import {
  isPendingPurchase,
  mapPlayPurchase,
  mapPlaySubscriptionProducts,
  isPlayCancelled,
} from "./googlePlayBilling.map";
import { ANDROID_PACKAGE_NAME } from "./storeIdentity";

export type {
  IapResult,
  PlayOffer,
  PlayPurchase,
  PlayReplacementMode,
  PlaySubscriptionProduct,
  PlaySubscriptionUpdate,
} from "./googlePlayBilling.types";
export { defaultOfferFor } from "./googlePlayBilling.map";

type Subscription = { remove(): void };

type IapModule = typeof import("react-native-iap");
type NativePurchase = import("react-native-iap").Purchase & { sku?: string };
let iapModule: IapModule | null | undefined;
let connected = false;
/** Raw native purchases, keyed by purchaseToken — module-local, never exported. */
const recentPurchases = new Map<string, NativePurchase>();

function loadIap(): IapModule | null {
  if (iapModule !== undefined) return iapModule;
  try {
    // Guarded require keeps Expo Go / stripped builds honest; Metro includes
    // this module only in the Android bundle via the .android.ts suffix.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    iapModule = require("react-native-iap") as IapModule;
  } catch {
    iapModule = null;
  }
  return iapModule;
}

function failure<T>(error: unknown, fallback: string, code: string): IapResult<T> {
  const value = error as { message?: unknown; code?: unknown } | null;
  return {
    ok: false,
    error: typeof value?.message === "string" && value.message ? value.message : fallback,
    code: typeof value?.code === "string" && value.code ? value.code : code,
  };
}

async function ensureConnection(iap: IapModule): Promise<IapResult<true>> {
  if (connected) return { ok: true, value: true };
  try {
    const initialized = await iap.initConnection();
    if (initialized === false) {
      return {
        ok: false,
        error: "Could not connect to Google Play billing.",
        code: "IAP_CONNECT_FAILED",
      };
    }
    connected = true;
    return { ok: true, value: true };
  } catch (error) {
    return failure(error, "Could not connect to Google Play billing.", "IAP_CONNECT_FAILED");
  }
}

export function playBillingSupported(): boolean {
  return loadIap() !== null;
}

export async function getSubscriptionOffers(
  skus: string[],
): Promise<IapResult<PlaySubscriptionProduct[]>> {
  if (skus.length === 0) {
    return { ok: false, error: "At least one Play product is required.", code: "IAP_NO_PRODUCTS" };
  }
  const iap = loadIap();
  if (!iap) {
    return {
      ok: false,
      error: "Google Play purchases are unavailable in this build.",
      code: "IAP_UNSUPPORTED",
    };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;
  try {
    const raw = (await iap.fetchProducts({ skus, type: "subs" })) ?? [];
    return { ok: true, value: mapPlaySubscriptionProducts(raw) };
  } catch (error) {
    return failure(error, "Could not load Google Play products.", "IAP_PRODUCTS_FAILED");
  }
}

/**
 * Shared event-driven purchase runner for launchPurchase and
 * launchSubscriptionUpdate: listeners first, then the requestPurchase call,
 * settled by the first matching event / error / 120s timeout.
 */
function runPurchaseFlow(
  iap: IapModule,
  sku: string,
  start: () => Promise<unknown>,
): Promise<IapResult<PlayPurchase>> {
  return new Promise<IapResult<PlayPurchase>>((resolve) => {
    let purchaseSubscription: Subscription | undefined;
    let errorSubscription: Subscription | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      purchaseSubscription?.remove();
      errorSubscription?.remove();
    };
    const settle = (result: IapResult<PlayPurchase>) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    try {
      purchaseSubscription = iap.purchaseUpdatedListener((raw: NativePurchase) => {
        const productId = raw?.productId ?? raw?.sku;
        if (productId !== sku) return;
        const handle = mapPlayPurchase(raw);
        if (!handle) {
          settle({
            ok: false,
            error: "Google Play returned no server-verifiable purchase token.",
            code: "IAP_NO_TRANSACTION",
          });
          return;
        }
        recentPurchases.set(handle.purchaseToken, raw);
        if (isPendingPurchase(raw)) {
          // Honest state: payment not complete yet (cash / carrier / approval
          // methods). RTDN completes it server-side; nothing to verify yet.
          settle({
            ok: false,
            error: "Google Play is still completing this purchase.",
            code: "IAP_PENDING",
          });
          return;
        }
        settle({ ok: true, value: handle });
      });
      errorSubscription = iap.purchaseErrorListener((error) => {
        if (error?.productId && error.productId !== sku) return;
        if (isPlayCancelled(error)) {
          settle({ ok: false, error: "Purchase cancelled.", code: "IAP_CANCELLED" });
          return;
        }
        settle(failure(error, "The purchase could not be completed.", "IAP_PURCHASE_FAILED"));
      });
    } catch (error) {
      settle(failure(error, "Could not listen for the Google Play result.", "IAP_LISTENER_FAILED"));
      return;
    }

    timer = setTimeout(() => {
      settle({
        ok: false,
        error: "Google Play did not return a purchase result in time.",
        code: "IAP_PURCHASE_TIMEOUT",
      });
    }, 120_000);

    void start().catch((error: unknown) => {
      if (isPlayCancelled(error)) {
        settle({ ok: false, error: "Purchase cancelled.", code: "IAP_CANCELLED" });
        return;
      }
      settle(failure(error, "The purchase could not be started.", "IAP_PURCHASE_FAILED"));
    });
  });
}

export async function launchPurchase(
  sku: string,
  offerToken?: string,
): Promise<IapResult<PlayPurchase>> {
  const iap = loadIap();
  if (!iap) {
    return {
      ok: false,
      error: "Google Play purchases are unavailable in this build.",
      code: "IAP_UNSUPPORTED",
    };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;

  return runPurchaseFlow(iap, sku, () =>
    iap.requestPurchase({
      request: {
        google: {
          skus: [sku],
          // Play Billing 5+ requires an offerToken for subscription purchases;
          // resolved from getSubscriptionOffers (base plan or eligible intro).
          subscriptionOffers: offerToken ? [{ sku, offerToken }] : [],
        },
      },
      type: "subs",
    }),
  );
}

/** Current Play purchases (tokens) for restore / reconcile. */
export async function queryPurchases(): Promise<IapResult<PlayPurchase[]>> {
  const iap = loadIap();
  if (!iap) {
    return {
      ok: false,
      error: "Google Play purchases are unavailable in this build.",
      code: "IAP_UNSUPPORTED",
    };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;
  try {
    const raw = (await iap.getAvailablePurchases()) ?? [];
    const purchases: PlayPurchase[] = [];
    for (const item of raw) {
      const handle = mapPlayPurchase(item);
      if (!handle) continue;
      recentPurchases.set(handle.purchaseToken, item);
      purchases.push(handle);
    }
    return { ok: true, value: purchases };
  } catch (error) {
    return failure(error, "Could not read your Google Play purchases.", "IAP_RESTORE_FAILED");
  }
}

/**
 * Plan change on the Play rail (design F6). Uses the 15.6.2 replacement
 * params: `purchaseToken` (the subscription being replaced) +
 * `subscriptionProductReplacementParams: { oldProductId, replacementMode }`
 * with replacementMode "charge-prorated-price" (upgrade — new plan starts
 * now, unused time credited) or "deferred" (downgrade — new plan starts at
 * the next renewal). The replacement purchase event carries the NEW
 * purchaseToken; the server resolves linkedPurchaseToken itself.
 */
export async function launchSubscriptionUpdate(
  update: PlaySubscriptionUpdate,
): Promise<IapResult<PlayPurchase>> {
  const iap = loadIap();
  if (!iap) {
    return {
      ok: false,
      error: "Google Play purchases are unavailable in this build.",
      code: "IAP_UNSUPPORTED",
    };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;

  return runPurchaseFlow(iap, update.sku, () =>
    iap.requestPurchase({
      request: {
        google: {
          skus: [update.sku],
          subscriptionOffers: [{ sku: update.sku, offerToken: update.offerToken }],
          purchaseToken: update.oldPurchaseToken,
          subscriptionProductReplacementParams: {
            oldProductId: update.oldSku,
            replacementMode: update.mode,
          },
        },
      },
      type: "subs",
    }),
  );
}

/**
 * Google Play subscription center deep link (design F7 — manage on the
 * purchase rail). Plain Linking so it works even when billing init failed.
 */
export async function openPlaySubscriptions(sku?: string): Promise<IapResult<true>> {
  const url = sku
    ? `https://play.google.com/store/account/subscriptions?sku=${encodeURIComponent(sku)}&package=${encodeURIComponent(ANDROID_PACKAGE_NAME)}`
    : "https://play.google.com/store/account/subscriptions";
  try {
    await Linking.openURL(url);
    return { ok: true, value: true };
  } catch (error) {
    return failure(error, "Could not open Google Play subscriptions.", "IAP_OPEN_STORE_FAILED");
  }
}
