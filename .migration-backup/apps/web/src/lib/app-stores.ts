import "server-only";

import {
  resolveStoreAvailability,
  type StoreAvailability,
  type StoreLink,
} from "./app-store-links";

/**
 * Server-only store-link resolver for the AIVO Learning mobile app
 * (apps/mobile, id: com.aivo.mobile).
 *
 * Reads the runtime contract (AIVO_APP_STORE_URL / AIVO_PLAY_STORE_URL, with
 * a temporary backward-compatible read of the NEXT_PUBLIC_* pair) and applies
 * the shape rules in `app-store-links.ts`. Server-only on purpose: the values
 * are per-environment configuration and must not be baked into the client
 * bundle — server components resolve them per request and hand the verified,
 * serializable `StoreLink[]` to the presentational layer.
 *
 * Fail-closed contract (public claim "app-availability"): unset ⇒ absent;
 * malformed, non-HTTPS, or off-host ⇒ absent (logged once so an operator can
 * see why a configured badge is missing); `[]` ⇒ every surface renders null.
 */

const warned = new Set<string>();

function warnOnce(a: StoreAvailability): void {
  if (!a.source || !a.rejection || a.rejection === "absent") return;
  const key = `${a.store}:${a.source}:${a.rejection}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(
    `[app-stores] ${a.source} is set but was rejected (${a.rejection}); the ${a.store} store action will not render.`,
  );
}

/** Per-store availability with the operator-facing rejection reason. */
export function resolveAppStoreAvailability(): StoreAvailability[] {
  const out = resolveStoreAvailability(process.env);
  for (const a of out) warnOnce(a);
  return out;
}

/** Verified live listings only, in render order (Apple, Google). */
export function resolveAppStoreLinks(): StoreLink[] {
  return resolveAppStoreAvailability()
    .map((a) => a.link)
    .filter((l): l is StoreLink => l !== null);
}

export type { StoreAvailability, StoreLink, StoreKind } from "./app-store-links";
