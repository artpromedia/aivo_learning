/**
 * Locale configuration for the Platform Admin control plane — a thin adapter over
 * the canonical registry in `@aivo/i18n-contract` (the SOLE locale registry: no
 * locale tag or native name is ever declared here).
 *
 * Resolution is COOKIE-ONLY, deliberately: operator deep links and query params
 * must survive a language change unchanged, so there is no `/[locale]` route
 * segment and the middleware performs no locale rewrites. The cookie is the
 * app's OWN (`aivo_admin_locale`) — operators are staff; their choice must not
 * leak into, or be overridden by, the public `aivo_locale` cookie a shared
 * browser profile may carry from aivolearning.com.
 *
 * This module is pure (no next/headers, no next-intl) so client components and
 * vitest node suites can import it directly.
 */
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_MAX_AGE,
  dirForLocale,
  negotiateAcceptLanguage,
  normalizeToSupported,
  type Direction,
  type SupportedLocale,
} from "@aivo/i18n-contract";

/** Platform-admin's own locale cookie. NOT the public `aivo_locale`. */
export const ADMIN_LOCALE_COOKIE = "aivo_admin_locale";

/** One year, same policy as the contract's public cookie. */
export const ADMIN_LOCALE_COOKIE_MAX_AGE = LOCALE_COOKIE_MAX_AGE;

/**
 * Resolve the operator's locale: `aivo_admin_locale` cookie → Accept-Language
 * negotiation → English. Both inputs go through the contract's normalizers, so
 * a garbage cookie ("xx", "en_US;drop", "") falls through instead of throwing.
 */
export function resolveAdminLocale(
  cookieValue: string | null | undefined,
  acceptLanguage: string | null | undefined,
): SupportedLocale {
  return (
    normalizeToSupported(cookieValue) ?? negotiateAcceptLanguage(acceptLanguage) ?? DEFAULT_LOCALE
  );
}

/** The `<html lang dir>` pair for a resolved locale (ar → rtl, all others ltr). */
export function htmlAttrsFor(locale: SupportedLocale): { lang: SupportedLocale; dir: Direction } {
  return { lang: locale, dir: dirForLocale(locale) };
}
