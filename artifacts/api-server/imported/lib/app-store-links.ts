import {
  STORE_ENV_VARS,
  validateStoreListingUrl,
  type StoreListingKind,
  type StoreListingRejection,
} from "@aivo/mobile-store-contract";

/**
 * App-store listing links — the ONE place store availability is decided.
 *
 * Pure module (no env reads, no server-only marker) so the resolution rules
 * are unit-testable and shared by the server resolver (`src/lib/app-stores.ts`)
 * and the surface tests. The URL shape rules themselves live in
 * `@aivo/mobile-store-contract` (`validateStoreListingUrl`), the same rule the
 * deploy pipeline and the release smoke apply, so no surface can accept a link
 * the others reject. Nothing here ever guesses a URL: the Apple listing needs
 * the numeric app id assigned at App Store Connect submission and the Play
 * listing needs the published package, so both are operator-configured per
 * environment and FAIL CLOSED — an unset, malformed, non-HTTPS, or off-host
 * value resolves to "absent" and every surface renders nothing for that store.
 *
 * Availability is a governed public claim (claim id "app-availability"): a
 * badge that 404s is a false claim, which is why absence is the default.
 */

export type StoreKind = StoreListingKind;
export type StoreLinkRejection = StoreListingRejection;

export interface StoreLink {
  store: StoreKind;
  /** Validated, normalized listing URL. Safe to pass to a client component. */
  url: string;
}

export interface StoreAvailability {
  store: StoreKind;
  /** The env var the value was read from, for operator-facing diagnostics. */
  source: string | null;
  link: StoreLink | null;
  rejection: StoreLinkRejection | null;
}

/** Runtime (server-only) variables — the canonical contract. */
export const APP_STORE_URL_ENV = STORE_ENV_VARS.appStoreUrl;
export const PLAY_STORE_URL_ENV = STORE_ENV_VARS.playStoreUrl;
/**
 * Backward-compatible names from the first (unmounted) badge implementation.
 * Read only when the runtime name is unset; scheduled for removal once every
 * environment carries the AIVO_* pair.
 */
export const LEGACY_APP_STORE_URL_ENV = "NEXT_PUBLIC_APP_STORE_URL";
export const LEGACY_PLAY_STORE_URL_ENV = "NEXT_PUBLIC_PLAY_STORE_URL";

const STORE_ENV: Record<StoreKind, readonly string[]> = {
  apple: [APP_STORE_URL_ENV, LEGACY_APP_STORE_URL_ENV],
  google: [PLAY_STORE_URL_ENV, LEGACY_PLAY_STORE_URL_ENV],
};

/** Stable render order: Apple first, then Google. */
export const STORE_ORDER: readonly StoreKind[] = ["apple", "google"];

/** The env var name a store's value was read from, or null when none is set. */
function pickSource(env: Readonly<Record<string, string | undefined>>, store: StoreKind): string | null {
  for (const name of STORE_ENV[store]) {
    const v = env[name];
    if (typeof v === "string" && v.trim()) return name;
  }
  return null;
}

/**
 * Resolve every store from an env-shaped record. Pure: pass `process.env`
 * from the server resolver, or a literal record from tests.
 */
export function resolveStoreAvailability(
  env: Readonly<Record<string, string | undefined>>,
): StoreAvailability[] {
  return STORE_ORDER.map((store) => {
    const source = pickSource(env, store);
    const result = validateStoreListingUrl(source ? env[source] : null, store);
    return {
      store,
      source,
      link: result.url ? { store, url: result.url } : null,
      rejection: result.rejection,
    };
  });
}

/** Verified links only, in render order. `[]` ⇒ every surface renders null. */
export function resolveStoreLinksFromEnv(
  env: Readonly<Record<string, string | undefined>>,
): StoreLink[] {
  return resolveStoreAvailability(env)
    .map((a) => a.link)
    .filter((l): l is StoreLink => l !== null);
}

export { validateStoreListingUrl };
