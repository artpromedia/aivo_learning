/** `next-intl` replacement built on use-intl (the framework-agnostic core next-intl wraps). */
import * as React from "react";
import { IntlProvider, useLocale, useMessages, useTimeZone } from "use-intl";
import type { AbstractIntlMessages, IntlError } from "use-intl";

// Explicit exports are required in Vite development: use-intl v3 is CommonJS,
// whose named exports cannot be forwarded with an ESM export-star.
export {
  IntlProvider, useLocale, useMessages, useTimeZone,
  useFormatter, useNow, useTranslations, createTranslator, createFormatter,
  IntlError, IntlErrorCode,
} from "use-intl";
export type { AbstractIntlMessages } from "use-intl";

const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

function onError(error: IntlError) {
  if (import.meta.env.DEV) console.warn(error.message);
}

export function NextIntlClientProvider({
  locale,
  messages,
  timeZone,
  children,
  ...rest
}: {
  locale?: string;
  messages?: AbstractIntlMessages | null;
  timeZone?: string;
  children?: React.ReactNode;
  [k: string]: unknown;
}) {
  let parentLocale: string | undefined;
  let parentMessages: AbstractIntlMessages | undefined;
  let parentTz: string | undefined;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    parentLocale = useLocale();
    // eslint-disable-next-line react-hooks/rules-of-hooks
    parentMessages = useMessages();
    // eslint-disable-next-line react-hooks/rules-of-hooks
    parentTz = useTimeZone();
  } catch {
    /* no parent provider */
  }
  return (
    <IntlProvider
      onError={onError}
      {...(rest as object)}
      locale={locale ?? parentLocale ?? "en"}
      messages={messages ?? parentMessages}
      timeZone={timeZone ?? parentTz ?? browserTimeZone}
    >
      {children}
    </IntlProvider>
  );
}
