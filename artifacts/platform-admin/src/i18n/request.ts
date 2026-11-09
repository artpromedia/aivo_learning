/**
 * next-intl request config for the Platform Admin control plane.
 *
 * Locale precedence (cookie-only, no locale-prefixed routes — deep links and
 * query params must survive a language change byte-for-byte):
 *   1. `aivo_admin_locale` cookie (the operator's own choice; PA-scoped).
 *   2. Accept-Language negotiation (contract `negotiateAcceptLanguage`).
 *   3. English.
 */
import { getRequestConfig } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import { cookies, headers } from "next/headers";
import { ADMIN_LOCALE_COOKIE, resolveAdminLocale } from "./config";
import { loadMessages } from "./messages";

export default getRequestConfig(async () => {
  let cookieValue: string | null = null;
  let acceptLanguage: string | null = null;
  try {
    cookieValue = (await cookies()).get(ADMIN_LOCALE_COOKIE)?.value ?? null;
    acceptLanguage = (await headers()).get("accept-language");
  } catch {
    // Outside a request scope (build-time metadata, ISR shells): fall through
    // to the English default rather than crashing the render.
  }
  const locale = resolveAdminLocale(cookieValue, acceptLanguage);
  return { locale, messages: (await loadMessages(locale)) as AbstractIntlMessages };
});
