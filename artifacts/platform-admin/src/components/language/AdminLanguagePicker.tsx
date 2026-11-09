"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  LOCALE_NATIVE_NAMES,
  publicLocaleOptions,
  type LocaleDisabledReason,
  type LocaleOption,
  type LocaleReadiness,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import { LanguagePicker, useLanguageAnnouncer, type LanguagePickerLabels } from "@aivo/language-picker";
import { ADMIN_LOCALE_COOKIE, ADMIN_LOCALE_COOKIE_MAX_AGE } from "@/i18n/config";
import type { LanguageAnnouncements } from "@/i18n/announcements";

/**
 * Platform-admin wrapper of the shared @aivo/language-picker.
 *
 * Options come from `publicLocaleOptions(currentLocale)` — operators are AIVO
 * staff with no organization policy in scope, and the public rows exist before
 * (and independent of) any account request, so the list is never empty.
 *
 * Commit contract (unified language brief):
 *   · write the PA-scoped `aivo_admin_locale` cookie (1y, lax, path=/),
 *   · `router.refresh()` — the route, query string, and hash stay identical
 *     (cookie-only resolution; there is no locale-prefixed redirect),
 *   · announce EXACTLY ONCE through the shared live region: success in the
 *     NEW language (sentence pre-rendered server-side from the NEW locale's
 *     catalog), failure in the OLD. No toast.
 */
export function AdminLanguagePicker({
  announcements,
  variant = "light",
  align = "end",
  compact = false,
  testIdPrefix = "pa-lang",
}: {
  announcements: LanguageAnnouncements;
  variant?: "light" | "ghost" | "glass";
  align?: "start" | "end";
  compact?: boolean | "belowSm";
  testIdPrefix?: string;
}) {
  const locale = useLocale() as SupportedLocale;
  const t = useTranslations("language");
  const router = useRouter();
  const announce = useLanguageAnnouncer();

  const options = useMemo(() => publicLocaleOptions(locale), [locale]);

  const labels: LanguagePickerLabels = {
    triggerLabel: t("switcher.triggerLabel", { locale: LOCALE_NATIVE_NAMES[locale] }),
    title: t("switcher.title"),
    searchPlaceholder: t("switcher.searchPlaceholder"),
    count: t("switcher.count", { count: options.length }),
    current: t("switcher.current"),
    footer: t("switcher.footerAdmin"),
    emptyTitle: (query: string) => t("switcher.emptyTitle", { query }),
    emptyHelp: t("switcher.emptyHelp"),
    readiness: (readiness: LocaleReadiness) =>
      readiness === "certified"
        ? t("status.certified")
        : readiness === "in_preparation"
          ? t("status.beingAdded")
          : t("status.lessonsOnly"),
    disabledReason: (reason: LocaleDisabledReason) =>
      reason === "released"
        ? t("status.notReleased")
        : reason === "account"
          ? t("status.accountRestricted")
          : reason === "temp"
            ? t("status.tempUnavailable")
            : t("status.unavailableForOrg"),
    unavailableForOrg: t("status.unavailableForOrg"),
  };

  function onCommit(option: LocaleOption) {
    if (option.tag === locale) return; // selecting the current language is a no-op, not a change
    try {
      document.cookie = `${ADMIN_LOCALE_COOKIE}=${option.tag}; path=/; max-age=${ADMIN_LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
      router.refresh();
      // ONE announcement, in the NEW language, naming the new language.
      announce({ text: announcements.changed[option.tag], lang: option.tag, assertive: false });
    } catch {
      // Nothing persisted — announce the failure in the OLD language.
      announce({ text: announcements.failed[locale], lang: locale, assertive: true });
    }
  }

  return (
    <LanguagePicker
      currentLocale={locale}
      options={options}
      labels={labels}
      onCommit={onCommit}
      variant={variant}
      align={align}
      compact={compact}
      testIdPrefix={testIdPrefix}
    />
  );
}
