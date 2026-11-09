import * as React from "react";
import { Router as WouterRouter } from "wouter";
import { NextIntlClientProvider } from "next-intl";
import { LanguageLiveRegion } from "@aivo/language-picker";
import { htmlAttrsFor } from "@/i18n/config";
import { resolveWorkspaceTheme } from "@/lib/theme/workspace-theme";
import { AppRouter } from "@/next-compat/AppRouter";
import { useDefaultRouter } from "@/next-compat/navigation";
import {
  activateLocale,
  getIntlState,
  getRefreshVersion,
  resolveLocale,
  subscribeIntl,
  subscribeRefresh,
} from "@/next-compat/runtime";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** router.refresh() after a language change re-reads the aivo_admin_locale cookie. */
function LocaleSync() {
  const refresh = React.useSyncExternalStore(subscribeRefresh, getRefreshVersion);
  useDefaultRouter(); // registers the wouter navigator for thrown redirects
  React.useEffect(() => {
    const next = resolveLocale();
    if (next !== getIntlState().locale) void activateLocale(next);
  }, [refresh]);
  return null;
}

/** Equivalent of the original app/layout.tsx root tree. */
function RootShell() {
  const intl = React.useSyncExternalStore(subscribeIntl, getIntlState);
  React.useEffect(() => {
    const { lang, dir } = htmlAttrsFor(intl.locale);
    const html = document.documentElement;
    html.lang = lang;
    html.dir = dir;
    html.dataset.workspaceTheme = resolveWorkspaceTheme();
  }, [intl.locale]);
  return (
    <NextIntlClientProvider locale={intl.locale} messages={intl.messages as never}>
      <LanguageLiveRegion>
        <LocaleSync />
        <AppRouter />
      </LanguageLiveRegion>
    </NextIntlClientProvider>
  );
}

function App() {
  return (
    <WouterRouter base={BASE}>
      <RootShell />
    </WouterRouter>
  );
}

export default App;
