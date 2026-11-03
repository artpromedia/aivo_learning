/**
 * Catalog lookup + message resolution — PURE (no React, no React Native), so
 * the node suite can exercise the exact code the app runs rather than a
 * transcription of it.
 *
 * This is the boundary the audit's UI-STR-01 identified: the old resolver
 * answered a failed lookup with `namespace + "." + key`, which is how a dotted
 * internal identifier reaches a button, a heading or an accessibility label.
 * Nothing here can return a key. Every path ends in complete, formatted text
 * or in `onDefect`, which decides between throwing (development and tests) and
 * the independent recovery copy (production) — never an empty string, and
 * never a guessed label.
 */
import type { SupportedLocale } from "@aivo/i18n-contract";
// Explicit .ts specifiers (allowImportingTsExtensions is on for this app) so
// node's type-stripping test runner resolves these without a bundler.
import { tryFormatMessage, type Vals } from "./i18n-format.ts";
import {
  recoveryCopy,
  reportMessageDefect,
  shouldThrowOnMessageDefect,
  type MessageDefectReason,
} from "./i18n-recovery.ts";

export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function cloneCatalogValue(value: unknown): Json {
  if (Array.isArray(value)) return value.map(cloneCatalogValue);
  if (isPlainObject(value)) return mergeCatalogOverlay({}, value);
  return value as Json;
}

export function mergeCatalogOverlay(base: unknown, overlay: unknown): Json {
  if (!isPlainObject(base) || !isPlainObject(overlay)) return cloneCatalogValue(overlay);

  const merged: { [key: string]: Json } = {};
  for (const [key, value] of Object.entries(base)) {
    merged[key] = cloneCatalogValue(value);
  }
  for (const [key, value] of Object.entries(overlay)) {
    merged[key] = Object.prototype.hasOwnProperty.call(base, key)
      ? mergeCatalogOverlay(base[key], value)
      : cloneCatalogValue(value);
  }
  return merged;
}

export function lookupIn(catalog: unknown, path: string): Json | undefined {
  return path.split(".").reduce<Json | undefined>((o, k) => {
    if (o && typeof o === "object" && !Array.isArray(o)) return (o as Record<string, Json>)[k];
    return undefined;
  }, catalog as Json);
}

/**
 * Look a key up in the active locale, falling back to English per key when it
 * is missing or blank — the same deep-merge-fallback semantics next-intl gives
 * the web app.
 *
 * English fallback is a RESILIENCE mechanism, not evidence of translation: a
 * key that only resolves through English is still an untranslated screen in
 * that locale, which is what the catalog gate is for.
 */
export function lookupMessage(
  catalogs: Record<SupportedLocale, unknown>,
  locale: SupportedLocale,
  path: string,
): Json | undefined {
  const primary = lookupIn(catalogs[locale], path);
  if (primary !== undefined && primary !== "") return primary;
  return lookupIn(catalogs.en, path);
}

/**
 * The single place a message defect turns into rendered text.
 *
 * Development and tests THROW, so the broken reference is fixed at the call
 * site that caused it instead of shipping. Production records the defect and
 * returns the independent recovery copy from ./i18n-recovery — which does not
 * read the catalogs, so this cannot recurse through the resolver that just
 * failed.
 */
export function onDefect(
  key: string,
  locale: SupportedLocale,
  reason: MessageDefectReason,
  detail?: string,
): string {
  const defect = reportMessageDefect({ key, reason, locale, detail });
  if (shouldThrowOnMessageDefect()) {
    throw new Error(
      `[i18n] ${defect.reason} for "${key}" (${locale})` +
        (detail ? ` — ${detail}` : "") +
        `. Fix the catalog entry or the call site; a translation key must never reach the UI.`,
    );
  }
  return recoveryCopy(locale, "unavailable");
}

/**
 * Resolve one message to finished text.
 *
 * All three failure modes the audit found route through `onDefect` rather than
 * becoming visible syntax:
 *   • the key is missing from the target AND English catalogs  → "missing-key"
 *   • the path lands on an object (a namespace, not a message) → "not-a-string"
 *   • the message exists but its arguments do not resolve      → "format-failed"
 */
export function resolveMessage(
  catalogs: Record<SupportedLocale, unknown>,
  locale: SupportedLocale,
  key: string,
  vals?: Vals,
): string {
  const v = lookupMessage(catalogs, locale, key);
  if (typeof v !== "string") {
    return onDefect(key, locale, v === undefined ? "missing-key" : "not-a-string");
  }
  const formatted = tryFormatMessage(v, locale, vals);
  if (formatted.ok) return formatted.value;
  // Rendering the message anyway would put `{name}` or a raw
  // `{count, plural, …}` block on screen — the exact defect this path exists
  // to prevent.
  return onDefect(key, locale, "format-failed", formatted.error.message);
}
