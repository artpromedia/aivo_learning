import { getRequestConfig } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import { cookies, headers } from "next/headers";
import { defaultLocale, isValidLocale, LOCALE_COOKIE, dirForLocale, type Locale } from "./config";
import { EffectiveLanguageResolver } from "@aivo/i18n-contract/resolver";
import { normalizeToSupported, readinessByLocale } from "@aivo/i18n-contract";
import { countFallbacks, recordCatalogFallback } from "./fallbackTelemetry";

// Re-export the locale API that server code and tests import from this module.
export { locales, defaultLocale, LOCALE_COOKIE } from "./config";
export type AppLocale = Locale;

/** Writing direction for a locale ("rtl" for Arabic/Hebrew/Persian/Urdu, else "ltr").
 *  Null-safe wrapper over config's dirForLocale so callers can pass an unknown value. */
export function localeDirection(locale: string | undefined | null): "rtl" | "ltr" {
  return dirForLocale((locale ?? "").trim().toLowerCase());
}

/** Validate a raw cookie/header value against supported locales (base code, case-insensitive). */
export function negotiateLocale(raw: string | undefined | null): Locale {
  const base = (raw ?? "").trim().toLowerCase().replaceAll("_", "-").split("-")[0] ?? "";
  return isValidLocale(base) ? base : defaultLocale;
}

/**
 * The authenticated user's stored preference and their organization's policy, or nulls.
 *
 * Read directly from the store rather than over HTTP: this runs on every server render, and a
 * round trip to the BFF from inside the BFF would put a network hop on the critical path of
 * the first paint. Best-effort by design — an unavailable database must degrade to the cookie
 * and `Accept-Language` path, not blank the page. A read failure means "no preference known",
 * which is exactly what the tiers below it are for.
 */
async function loadAccountLanguage(): Promise<{
  user: { uiLocale?: Locale; explicit?: boolean } | null;
  org: { defaultLocale: Locale; allowedLocales: Locale[]; fallbackLocale: Locale } | null;
}> {
  try {
    const [{ getActor }, { getDb }, { webUserLanguagePreferences }, { and, eq }] =
      await Promise.all([
        import("@/server/core/http"),
        import("@/server/db/client"),
        import("@/server/db/schema"),
        import("drizzle-orm"),
      ]);
    const actor = await getActor();
    if (!actor) return { user: null, org: null };
    const db = await getDb();
    const [row] = await db
      .select()
      .from(webUserLanguagePreferences)
      .where(
        and(
          eq(webUserLanguagePreferences.tenantId, actor.tenantId),
          eq(webUserLanguagePreferences.userId, actor.id),
        ),
      );
    if (!row) return { user: null, org: null };
    // The column is plain text, so it is normalized on the way out rather than trusted. A
    // value that cannot be resolved reads as no preference at all, which lets the tiers below
    // answer instead of stranding the user on a locale the registry does not ship.
    const stored = normalizeToSupported(row.uiLocale);
    if (!stored) return { user: null, org: null };
    return { user: { uiLocale: stored, explicit: row.explicit }, org: null };
  } catch {
    // Never let a language lookup take the page down.
    return { user: null, org: null };
  }
}

/**
 * Resolve the active locale by the canonical precedence:
 *
 *   explicit route override → authenticated user preference → organization default
 *   → locale cookie → Accept-Language → English
 *
 * The user preference tier is the one that was missing: before it, a signed-in parent who had
 * chosen Spanish got English on any device whose cookie had been cleared, because the cookie
 * was the only thing that had ever recorded the choice.
 *
 * Precedence itself lives in `EffectiveLanguageResolver`, shared with identity-svc, family-svc
 * and the mobile provider — this function's whole job is to GATHER the inputs. Re-implementing
 * the ordering here is how the four surfaces drifted apart the first time.
 */
async function resolveLocale(): Promise<Locale> {
  const h = await headers();
  const cookieStore = await cookies();
  const { user, org } = await loadAccountLanguage();

  const resolved = new EffectiveLanguageResolver({
    // Set by the middleware when a "/<locale>" URL is rewritten, so a locale-prefixed
    // marketing page always renders in the URL's language.
    explicit: h.get("x-aivo-locale"),
    user,
    org,
    cookie: cookieStore.get(LOCALE_COOKIE)?.value,
    acceptLanguage: h.get("accept-language"),
    readiness: readinessByLocale(),
  }).forUI();

  return isValidLocale(resolved.locale) ? resolved.locale : defaultLocale;
}

type Messages = Record<string, unknown>;

/** Deep-merge `over` onto `base`; skips empty/nullish overrides so untranslated keys
 *  keep the English source. Objects merge recursively; scalars/arrays replace. */
export function deepMerge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    if (v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)) {
      out[k] = deepMerge(b as Messages, v as Messages);
    } else if (v !== undefined && v !== null && v !== "") {
      out[k] = v;
    }
  }
  return out;
}

async function loadCatalog(locale: Locale): Promise<Messages> {
  const [base, access] = await Promise.all([
    import(`../../messages/${locale}.json`),
    import(`../../messages/access/${locale}.json`),
  ]);
  const messages = base.default as Messages;
  return { ...messages, auth: { ...(messages.auth as Messages), access: access.default } };
}

/**
 * Load a locale's messages, deep-merged over English so a partial translation
 * gracefully falls back to the source string instead of throwing.
 *
 * The fallback stays — blanking a page over a missing key would be the worse
 * failure — but it is no longer SILENT. Both shapes are recorded: a catalog
 * that could not be imported at all (every screen renders English), and a
 * catalog that loaded with some keys still resolving through English. English
 * substitution is an observable defect on a journey certified in another
 * supported locale, never evidence that the journey is translated.
 */
export async function loadMessages(locale: Locale): Promise<Messages> {
  const en = await loadCatalog(defaultLocale);
  if (locale === defaultLocale) return en;
  let translated: Messages;
  try {
    translated = await loadCatalog(locale);
  } catch {
    // No catalog for this locale: every key still resolves, in English. For a
    // SUPPORTED locale this is always unexpected, so it is reported as its own
    // event rather than blending into the per-key count.
    recordCatalogFallback({
      kind: "catalog-missing",
      locale,
      fallbackKeys: 0,
      totalKeys: 0,
      sampleKeys: [],
    });
    return en;
  }
  const merged = deepMerge(en, translated);
  const counted = countFallbacks(en, merged);
  if (counted.fallbackKeys > 0) {
    recordCatalogFallback({ kind: "keys-missing", locale, ...counted });
  }
  return merged;
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  return { locale, messages: (await loadMessages(locale)) as AbstractIntlMessages };
});
