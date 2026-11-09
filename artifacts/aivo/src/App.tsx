import * as React from "react";
import { Router as WouterRouter, useLocation } from "wouter";
import { NextIntlClientProvider } from "next-intl";
import { ToastProvider } from "@/components/primitives/Toast";
import { LocaleLiveRegion } from "@/hooks/useLocalePreferences";
import { dirForLocale } from "@/i18n/config";
import { resolveWorkspaceTheme } from "@/lib/theme/workspace-theme";
import { AppRouter } from "@/next-compat/AppRouter";
import {
  activateLocale,
  getIntlState,
  getRefreshVersion,
  resolveLocale,
  subscribeIntl,
  subscribeRefresh,
} from "@/next-compat/runtime";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Re-resolves the locale on navigation (URL prefix) and on router.refresh() (cookie change). */
function LocaleSync() {
  const [location] = useLocation();
  const refresh = React.useSyncExternalStore(subscribeRefresh, getRefreshVersion);
  React.useEffect(() => {
    const next = resolveLocale(location);
    if (next !== getIntlState().locale) void activateLocale(next);
  }, [location, refresh]);
  return null;
}

/** Equivalent of the original app/layout.tsx root tree. */
function RootShell() {
  const intl = React.useSyncExternalStore(subscribeIntl, getIntlState);
  React.useEffect(() => {
    const html = document.documentElement;
    html.lang = intl.locale;
    html.dir = dirForLocale(intl.locale);
    html.dataset.workspaceTheme = resolveWorkspaceTheme();
  }, [intl.locale]);
  return (
    <NextIntlClientProvider locale={intl.locale} messages={intl.messages as never}>
      <LocaleLiveRegion>
        <ToastProvider>
          <LocaleSync />
          <AppRouter />
        </ToastProvider>
      </LocaleLiveRegion>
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
