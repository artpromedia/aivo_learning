"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { LOCALE_NATIVE_NAMES, isSupportedLocale } from "@aivo/i18n-contract";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";

/**
 * The auth zone's language control — one mount in the `(auth)` layout covers sign-in,
 * sign-up, verification, forgot/reset password, invitation acceptance, welcome, context
 * selection and the recoverable error states rendered inside those routes.
 *
 * Two contracts distinguish it from the plain switcher:
 *
 *   1. **Nothing is lost.** The switcher re-issues the current URL (path + query + hash)
 *      under the new locale prefix, so `returnTo`, invitation and verification tokens and
 *      the signed auth-state cookie survive the change. There is no redirect home.
 *   2. **Expectations are set.** After a pre-auth change, the `language.auth.keep` note
 *      renders under the control: the choice lives on this device now and is written to the
 *      account after sign-in (the device→account seeding path, `source: "device_hint"`).
 */
export function AuthLanguageControl({ authenticated = false }: { authenticated?: boolean } = {}) {
  const t = useTranslations("language");
  const active = useLocale();
  // The locale this mount FIRST rendered with. A later render in a different locale means
  // the visitor changed language on an auth screen — exactly when the note earns its place.
  const initialLocale = React.useRef(active);
  const changed = active !== initialLocale.current;

  const localeName =
    isSupportedLocale(active) ? LOCALE_NATIVE_NAMES[active] : active;

  return (
    <div className="flex flex-col items-end gap-1.5" data-testid="auth-language-control">
      <LanguageSwitcher variant="light" compact="belowSm" fetchAccount={authenticated} />
      {changed ? (
        <p className="text-xs font-bold text-muted-strong" data-testid="auth-language-keep">
          {t("auth.keep", { locale: localeName })}
        </p>
      ) : null}
    </div>
  );
}
