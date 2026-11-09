/**
 * Render a client component under a REAL next-intl provider and the real
 * message catalog (jsdom suites only — start the test file with
 * `// @vitest-environment jsdom`).
 *
 * The repo's component tests render with `createRoot` + `act` (no
 * @testing-library in apps/web). This helper does the same and differs from
 * a mocked `useTranslations` in two ways that matter for copy tests: ICU
 * arguments, plurals and dates format exactly as in production, and every
 * next-intl error (a missing key, a missing ICU argument, an unparseable
 * message) is COLLECTED in `intlErrors` instead of silently rendering the key
 * path — so a test can assert the catalog actually carries what the
 * component asks for, in any locale.
 */
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages, type IntlError } from "next-intl";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import enMessages from "../../messages/en.json";

/** Every locale catalog shipped by apps/web (packages/i18n-contract). */
export const WEB_LOCALES = SUPPORTED_LOCALES;
export type WebLocale = (typeof WEB_LOCALES)[number];

/** Loads one locale's real catalog (lazily — each is ~1 MB). */
export async function messagesFor(locale: WebLocale): Promise<AbstractIntlMessages> {
  const mod = (await import(`../../messages/${locale}.json`)) as { default: AbstractIntlMessages };
  return mod.default;
}

export interface IntlRender {
  container: HTMLDivElement;
  /** Every next-intl error raised while rendering. */
  intlErrors: IntlError[];
  rerender(ui: React.ReactElement): Promise<void>;
  unmount(): void;
}

export async function renderWithIntl(
  ui: React.ReactElement,
  options: { locale?: WebLocale; messages?: AbstractIntlMessages } = {},
): Promise<IntlRender> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const locale = options.locale ?? "en";
  const messages = options.messages ?? (enMessages as unknown as AbstractIntlMessages);
  const intlErrors: IntlError[] = [];
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  // The provider wraps every render, so a rerender keeps it.
  const wrap = (node: React.ReactElement) => (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={messages}
      onError={(error) => {
        intlErrors.push(error);
      }}
    >
      {node}
    </NextIntlClientProvider>
  );
  await act(async () => root.render(wrap(ui)));
  return {
    container,
    intlErrors,
    rerender: async (next) => {
      await act(async () => root.render(wrap(next)));
    },
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}
