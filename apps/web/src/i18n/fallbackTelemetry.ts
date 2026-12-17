/**
 * Catalog-fallback observability (audit UI-STR-05).
 *
 * `loadMessages` deep-merges the target locale over English and, if the target
 * catalog cannot be imported at all, returns English. That is the right
 * RESILIENCE behaviour — a missing translation must not blank a page — but it
 * is not evidence that a screen is translated, and until now it happened
 * silently. A Spanish-certified journey could be rendering English end to end
 * with nothing anywhere saying so.
 *
 * This records the two distinct events so the difference is visible:
 *
 *   catalog-missing  the whole target catalog failed to import. Every string
 *                    on every screen in that locale is English. Always
 *                    unexpected for a supported locale.
 *   keys-missing     the catalog loaded but N keys fell through to English.
 *                    Expected during translation, a release blocker for a
 *                    journey certified in that locale.
 *
 * Deliberately PII-free and bounded: locale, counts and a small sample of KEY
 * PATHS — never message values, which carry learner and school names. Nothing
 * here throws: a fallback must stay a recovery, and telemetry about a recovery
 * must never become the failure.
 */

export type FallbackKind = "catalog-missing" | "keys-missing";

export interface CatalogFallbackEvent {
  kind: FallbackKind;
  locale: string;
  /** How many keys resolved through English. 0 is a fully translated catalog. */
  fallbackKeys: number;
  /** Total string leaves in the source catalog, for a meaningful ratio. */
  totalKeys: number;
  /** A bounded sample of the key PATHS that fell back — never their values. */
  sampleKeys: string[];
  at: string;
}

const RING_MAX = 20;
const SAMPLE_MAX = 25;
const ring: CatalogFallbackEvent[] = [];
const listeners = new Set<(event: CatalogFallbackEvent) => void>();

/**
 * Count the source keys a merged catalog still answers with the English
 * string, and sample their paths.
 *
 * Comparing merged-vs-source rather than target-vs-source is deliberate: it
 * measures what the reader ACTUALLY sees. An identical string is counted as a
 * fallback here — some are legitimately identical across languages (proper
 * nouns, "OK"), which is why this is a signal to investigate rather than a
 * gate. The catalog audit owns the pass/fail decision and its exceptions.
 */
export function countFallbacks(
  source: Record<string, unknown>,
  merged: Record<string, unknown>,
): { fallbackKeys: number; totalKeys: number; sampleKeys: string[] } {
  let fallbackKeys = 0;
  let totalKeys = 0;
  const sampleKeys: string[] = [];

  const walk = (a: unknown, b: unknown, path: string) => {
    if (typeof a === "string") {
      totalKeys++;
      if (b === a) {
        fallbackKeys++;
        if (sampleKeys.length < SAMPLE_MAX) sampleKeys.push(path);
      }
      return;
    }
    if (!a || typeof a !== "object" || Array.isArray(a)) return;
    for (const [key, value] of Object.entries(a as Record<string, unknown>)) {
      const next =
        b && typeof b === "object" && !Array.isArray(b)
          ? (b as Record<string, unknown>)[key]
          : undefined;
      walk(value, next, path ? `${path}.${key}` : key);
    }
  };

  walk(source, merged, "");
  return { fallbackKeys, totalKeys, sampleKeys };
}

/** Record one fallback event. Never throws. */
export function recordCatalogFallback(
  event: Omit<CatalogFallbackEvent, "at">,
): CatalogFallbackEvent | null {
  try {
    const recorded: CatalogFallbackEvent = { ...event, at: new Date().toISOString() };
    ring.push(recorded);
    if (ring.length > RING_MAX) ring.shift();
    for (const listener of listeners) {
      try {
        listener(recorded);
      } catch {
        /* a bad listener never breaks the render */
      }
    }
    if (process.env.NODE_ENV !== "production") {
      const detail =
        recorded.kind === "catalog-missing"
          ? `no catalog for "${recorded.locale}" — the whole UI renders in English`
          : `${recorded.fallbackKeys}/${recorded.totalKeys} keys fell back to English`;
      // eslint-disable-next-line no-console
      console.warn(`[i18n] ${recorded.locale}: ${detail}`);
    }
    return recorded;
  } catch {
    return null;
  }
}

/** All recorded events, oldest first — read by tests and by the release gate. */
export function recentCatalogFallbacks(): readonly CatalogFallbackEvent[] {
  return ring;
}

/** Subscribe to future events (the analytics sink attaches here). */
export function onCatalogFallback(listener: (event: CatalogFallbackEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test/reset hook. */
export function _resetCatalogFallbacks(): void {
  ring.length = 0;
  listeners.clear();
}

/**
 * A message that could not be resolved at render time (design sweep P1).
 * Production renders nothing for it (./missing-message.ts) and records the
 * key PATH and the next-intl error code here: never the message value or its
 * arguments. Each key is reported once per process, and the ring is bounded.
 */
export interface MissingMessageEvent {
  key: string;
  code: string;
  at: string;
}

const missingRing: MissingMessageEvent[] = [];
const missingSeen = new Set<string>();
const missingListeners = new Set<(event: MissingMessageEvent) => void>();
const MISSING_SEEN_MAX = 500;

/** Record one unresolved message key. Never throws. */
export function recordMissingMessage(event: Omit<MissingMessageEvent, "at">): MissingMessageEvent | null {
  try {
    if (missingSeen.has(event.key)) return null;
    if (missingSeen.size < MISSING_SEEN_MAX) missingSeen.add(event.key);
    const recorded: MissingMessageEvent = { key: event.key, code: event.code, at: new Date().toISOString() };
    missingRing.push(recorded);
    if (missingRing.length > RING_MAX) missingRing.shift();
    for (const listener of missingListeners) {
      try {
        listener(recorded);
      } catch {
        /* a bad listener never breaks the render */
      }
    }
    // eslint-disable-next-line no-console
    console.warn(`[i18n] missing message ${recorded.key} (${recorded.code})`);
    return recorded;
  } catch {
    return null;
  }
}

/** Unresolved keys recorded so far, oldest first. */
export function recentMissingMessages(): readonly MissingMessageEvent[] {
  return missingRing;
}

/** Subscribe to future unresolved keys (the analytics sink attaches here). */
export function onMissingMessage(listener: (event: MissingMessageEvent) => void): () => void {
  missingListeners.add(listener);
  return () => {
    missingListeners.delete(listener);
  };
}

/** Test/reset hook. */
export function _resetMissingMessages(): void {
  missingRing.length = 0;
  missingSeen.clear();
  missingListeners.clear();
}
