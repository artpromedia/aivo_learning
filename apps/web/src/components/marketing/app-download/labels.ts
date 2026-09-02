import type { StoreKind } from "@/lib/app-store-links";

/**
 * Localized strings every app-download surface needs. Built from the
 * `marketing.appDownload` namespace by either `getTranslations` (server) or
 * `useTranslations` (client) — the shape is what the presentational
 * components take, so no component ever reaches into next-intl itself.
 */
export interface AppDownloadLabels {
  /** Visible label per store, e.g. "App Store" / "Google Play". */
  visible: Record<StoreKind, string>;
  /**
   * Accessible name per store — unambiguous and destination-bearing, e.g.
   * "Download AIVO Learning on the Apple App Store".
   */
  aria: Record<StoreKind, string>;
}

/** Minimal translator contract shared by next-intl's server and client `t`. */
export type TranslateFn = (key: string) => string;

export function appDownloadLabels(t: TranslateFn): AppDownloadLabels {
  return {
    visible: { apple: t("appStoreShort"), google: t("playStoreShort") },
    aria: { apple: t("appStoreAria"), google: t("playStoreAria") },
  };
}
