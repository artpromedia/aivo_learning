"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, usePathname } from "next/navigation";
import {
  DEFAULT_LOCALE,
  LOCALE_NATIVE_NAMES,
  isSupportedLocale,
  publicLocaleOptions,
  type LocaleDisabledReason,
  type LocaleOption,
  type LocaleReadiness,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import {
  LanguagePicker,
  useLanguageAnnouncer,
  type LanguagePickerLabels,
} from "@aivo/language-picker";
import { commitLocaleChange } from "./switch-locale";

/** Translated readiness chip for a committable row — worded, never colour alone. */
export function readinessLabel(
  ts: (key: "certified" | "lessonsOnly" | "beingAdded") => string,
  readiness: LocaleReadiness,
): string {
  if (readiness === "certified") return ts("certified");
  if (readiness === "in_preparation") return ts("beingAdded");
  // lessons_only and certified_open_findings both claim lessons only.
  return ts("lessonsOnly");
}

/** Translated worded reason for a disabled row. */
export function disabledReasonLabel(
  ts: (
    key: "notReleased" | "unavailableForOrg" | "accountRestricted" | "tempUnavailable",
  ) => string,
  reason: LocaleDisabledReason,
): string {
  if (reason === "org") return ts("unavailableForOrg");
  if (reason === "account") return ts("accountRestricted");
  if (reason === "temp") return ts("tempUnavailable");
  return ts("notReleased");
}

/**
 * Help Center language switcher — a thin wrapper over the shared @aivo/language-picker.
 *
 * The Help Center is a public site: rows come from `publicLocaleOptions` (the contract
 * registry — present before ANY request resolves, never empty, no account/org overlay),
 * every label comes from this app's `language.*` catalogs, and the commit keeps the HC's
 * existing semantics: aivo_locale cookie + locale-prefixed navigation, preserving route,
 * query, and hash, then ONE live-region announcement in the new language via the
 * LanguageLiveRegion mounted in the root layout.
 */
export function LanguageSwitcher({
  variant = "light",
  compact = false,
  align = "end",
}: {
  variant?: "light" | "ghost" | "glass";
  compact?: boolean | "belowSm";
  align?: "start" | "end";
}) {
  const rawLocale = useLocale();
  const active: SupportedLocale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const t = useTranslations("language.switcher");
  const ts = useTranslations("language.status");
  const router = useRouter();
  const pathname = usePathname();
  const announce = useLanguageAnnouncer();

  const options = React.useMemo(() => publicLocaleOptions(active), [active]);

  const labels: LanguagePickerLabels = {
    triggerLabel: t("triggerLabel", { locale: LOCALE_NATIVE_NAMES[active] }),
    title: t("title"),
    searchPlaceholder: t("searchPlaceholder"),
    count: t("count", { count: options.length }),
    current: t("current"),
    footer: t("footer"),
    emptyTitle: (query: string) => t("emptyTitle", { query }),
    emptyHelp: t("emptyHelp"),
    readiness: (readiness) => readinessLabel(ts, readiness),
    disabledReason: (reason) => disabledReasonLabel(ts, reason),
    unavailableForOrg: ts("unavailableForOrg"),
  };

  const onCommit = React.useCallback(
    async (option: LocaleOption) => {
      await commitLocaleChange(option, {
        activeLocale: active,
        pathname: pathname || "/",
        search: window.location.search,
        hash: window.location.hash,
        persist: (cookie) => {
          document.cookie = cookie;
        },
        navigate: (url) => router.push(url),
        announce,
      });
    },
    [active, pathname, router, announce],
  );

  return (
    <LanguagePicker
      currentLocale={active}
      options={options}
      labels={labels}
      onCommit={onCommit}
      variant={variant}
      compact={compact}
      align={align}
      testIdPrefix="hc-lang"
    />
  );
}
