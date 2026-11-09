export interface IapProduct {
  sku: string;
  /** Localized price string from StoreKit (for example, "$9.99"). */
  localizedPrice: string;
  title: string;
  description: string;
}

export type IapResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; code?: string };

/** A server-verifiable StoreKit transaction and its stable transaction identity. */
export interface SignedPurchase {
  productId: string;
  signedTransaction: string;
  transactionId: string;
}
