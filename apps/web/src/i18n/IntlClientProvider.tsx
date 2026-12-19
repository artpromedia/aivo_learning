"use client";

/**
 * The app's next-intl client provider with the production fallback from
 * ./missing-message.ts (design sweep P1). Functions cannot cross from the
 * root layout (a Server Component) to the client, so the layout renders this
 * wrapper with plain props and the handlers are attached here.
 */
import type * as React from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { messageFallback, onIntlError } from "./missing-message";

export function IntlClientProvider({
  locale,
  messages,
  now,
  timeZone,
  children,
}: {
  locale: string;
  messages: AbstractIntlMessages;
  now?: Date;
  timeZone?: string;
  children: React.ReactNode;
}) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      now={now}
      timeZone={timeZone}
      getMessageFallback={(info) => messageFallback(info)}
      onError={(error) => onIntlError(error)}
    >
      {children}
    </NextIntlClientProvider>
  );
}
