/**
 * iOS StoreKit adapter for react-native-iap v15.
 *
 * Purchases follow the library's event contract: listeners are registered
 * before requestPurchase, the StoreKit JWS is relayed to billing-svc, and the
 * native transaction is retained until the server has verified it. Nothing is
 * acknowledged locally before the durable server entitlement exists.
 */
import type { IapProduct, IapResult, SignedPurchase } from "./iap.types";

export type { IapProduct, IapResult, SignedPurchase } from "./iap.types";

type Subscription = { remove(): void };

type IapModule = typeof import("react-native-iap");
type NativePurchase = import("react-native-iap").Purchase & {
  jwsRepresentationIos?: string;
  transactionReceipt?: string;
  sku?: string;
};
let iapModule: IapModule | null | undefined;
let connected = false;
const pendingTransactions = new Map<string, NativePurchase>();

function loadIap(): IapModule | null {
  if (iapModule !== undefined) return iapModule;
  try {
    // A guarded require keeps Expo Go honest while Metro includes this module
    // only in the iOS bundle through the .ios.ts platform suffix.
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

function isCancelled(error: unknown): boolean {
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

function signedFrom(raw: NativePurchase): SignedPurchase | null {
  // react-native-iap v15 exposes the iOS StoreKit JWS as the unified
  // purchaseToken. The legacy fields keep already-built clients restorable
  // during a rolling upgrade.
  const signedTransaction =
    raw?.purchaseToken ?? raw?.jwsRepresentationIos ?? raw?.transactionReceipt;
  const productId = raw?.productId ?? raw?.sku;
  const transactionId = raw?.id ?? raw?.transactionId;
  if (
    typeof signedTransaction !== "string" ||
    !signedTransaction ||
    typeof productId !== "string" ||
    !productId ||
    typeof transactionId !== "string" ||
    !transactionId
  ) {
    return null;
  }
  pendingTransactions.set(transactionId, raw);
  return { productId, signedTransaction, transactionId };
}

async function ensureConnection(iap: IapModule): Promise<IapResult<true>> {
  if (connected) return { ok: true, value: true };
  try {
    const initialized = await iap.initConnection();
    if (initialized === false) {
      return {
        ok: false,
        error: "Could not connect to the App Store.",
        code: "IAP_CONNECT_FAILED",
      };
    }
    connected = true;
    return { ok: true, value: true };
  } catch (error) {
    return failure(error, "Could not connect to the App Store.", "IAP_CONNECT_FAILED");
  }
}

export function iapSupported(): boolean {
  return loadIap() !== null;
}

export async function getProducts(skus: string[]): Promise<IapResult<IapProduct[]>> {
  if (skus.length === 0) {
    return { ok: false, error: "At least one App Store product is required.", code: "IAP_NO_PRODUCTS" };
  }
  const iap = loadIap();
  if (!iap) {
    return { ok: false, error: "App Store purchases are unavailable in this build.", code: "IAP_UNSUPPORTED" };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;

  try {
    const raw = (await iap.fetchProducts({ skus, type: "subs" })) ?? [];
    const products: IapProduct[] = raw.map((product) => ({
      sku: product.id,
      localizedPrice: product.displayPrice ?? String(product.price ?? ""),
      title: product.title ?? product.displayName ?? product.id,
      description: product.description ?? "",
    }));
    return { ok: true, value: products };
  } catch (error) {
    return failure(error, "Could not load App Store products.", "IAP_PRODUCTS_FAILED");
  }
}

export async function requestPurchase(sku: string): Promise<IapResult<SignedPurchase>> {
  const iap = loadIap();
  if (!iap) {
    return { ok: false, error: "App Store purchases are unavailable in this build.", code: "IAP_UNSUPPORTED" };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;

  return new Promise<IapResult<SignedPurchase>>((resolve) => {
    let purchaseSubscription: Subscription | undefined;
    let errorSubscription: Subscription | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      purchaseSubscription?.remove();
      errorSubscription?.remove();
    };
    const settle = (result: IapResult<SignedPurchase>) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    try {
      purchaseSubscription = iap.purchaseUpdatedListener((raw: NativePurchase) => {
        const productId = raw?.productId ?? raw?.sku;
        if (productId !== sku) return;
        const signed = signedFrom(raw);
        if (!signed) {
          settle({
            ok: false,
            error: "The App Store returned no server-verifiable signed transaction.",
            code: "IAP_NO_TRANSACTION",
          });
          return;
        }
        settle({ ok: true, value: signed });
      });
      errorSubscription = iap.purchaseErrorListener((error) => {
        if (error?.productId && error.productId !== sku) return;
        if (isCancelled(error)) {
          settle({ ok: false, error: "Purchase cancelled.", code: "IAP_CANCELLED" });
          return;
        }
        settle(failure(error, "The purchase could not be completed.", "IAP_PURCHASE_FAILED"));
      });
    } catch (error) {
      settle(failure(error, "Could not listen for the App Store result.", "IAP_LISTENER_FAILED"));
      return;
    }

    timer = setTimeout(() => {
      settle({
        ok: false,
        error: "The App Store did not return a purchase result in time.",
        code: "IAP_PURCHASE_TIMEOUT",
      });
    }, 120_000);

    void iap
      .requestPurchase({
        request: {
          apple: {
            sku,
            andDangerouslyFinishTransactionAutomatically: false,
          },
        },
        type: "subs",
      })
      .catch((error: unknown) => {
        if (isCancelled(error)) {
          settle({ ok: false, error: "Purchase cancelled.", code: "IAP_CANCELLED" });
          return;
        }
        settle(failure(error, "The purchase could not be started.", "IAP_PURCHASE_FAILED"));
      });
  });
}

export async function restorePurchases(): Promise<IapResult<SignedPurchase[]>> {
  const iap = loadIap();
  if (!iap) {
    return { ok: false, error: "App Store purchases are unavailable in this build.", code: "IAP_UNSUPPORTED" };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;

  try {
    const raw = (await iap.getAvailablePurchases({
      onlyIncludeActiveItemsIOS: true,
    })) ?? [];
    const purchases = raw
      .map(signedFrom)
      .filter((purchase: SignedPurchase | null): purchase is SignedPurchase => purchase !== null);
    return { ok: true, value: purchases };
  } catch (error) {
    return failure(error, "Could not restore App Store purchases.", "IAP_RESTORE_FAILED");
  }
}

/**
 * Native App Store manage-subscriptions sheet (design F7: an Apple-origin
 * subscription is managed on the Apple rail). react-native-iap 15.6.2 exposes
 * this as showManageSubscriptionsIOS().
 */
export async function showManageSubscriptions(): Promise<IapResult<true>> {
  const iap = loadIap();
  if (!iap) {
    return { ok: false, error: "App Store purchases are unavailable in this build.", code: "IAP_UNSUPPORTED" };
  }
  const connection = await ensureConnection(iap);
  if (!connection.ok) return connection;
  try {
    await iap.showManageSubscriptionsIOS();
    return { ok: true, value: true };
  } catch (error) {
    return failure(error, "Could not open App Store subscription management.", "IAP_MANAGE_FAILED");
  }
}

export async function finishTransaction(
  purchase: SignedPurchase,
): Promise<IapResult<true>> {
  const iap = loadIap();
  if (!iap) {
    return { ok: false, error: "App Store purchases are unavailable in this build.", code: "IAP_UNSUPPORTED" };
  }
  const raw = pendingTransactions.get(purchase.transactionId);
  if (!raw) {
    return {
      ok: false,
      error: "The verified App Store transaction is no longer available to acknowledge.",
      code: "IAP_TRANSACTION_NOT_FOUND",
    };
  }
  try {
    await iap.finishTransaction({ purchase: raw, isConsumable: false });
    pendingTransactions.delete(purchase.transactionId);
    return { ok: true, value: true };
  } catch (error) {
    return failure(
      error,
      "Your plan is active, but the App Store transaction could not be acknowledged yet.",
      "IAP_FINISH_FAILED",
    );
  }
}
