import type { ReactNode } from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { scopedClientMessages, type Messages } from "./messages";

/** Serialises a console's own platformB namespaces to its client islands only. */
export async function ScopedClientMessages({
  namespaces,
  omitPaths = [],
  children,
}: {
  namespaces: readonly string[];
  omitPaths?: readonly string[];
  children: ReactNode;
}) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={scopedClientMessages(messages as Messages, namespaces, omitPaths) as AbstractIntlMessages}
    >
      {children}
    </NextIntlClientProvider>
  );
}
