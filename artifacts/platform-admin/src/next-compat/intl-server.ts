/** `next-intl/server` replacement: reads the client runtime's active locale + messages. */
import { createFormatter, createTranslator } from "use-intl";
import type { AbstractIntlMessages } from "use-intl";
import { getIntlState } from "./runtime";

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

type NsArg = string | { locale?: string; namespace?: string } | undefined;

export async function getTranslations(arg?: NsArg): Promise<any> {
  const { locale, messages } = getIntlState();
  const namespace = typeof arg === "string" ? arg : arg?.namespace;
  return createTranslator({
    locale: (typeof arg === "object" && arg?.locale) || locale,
    messages: messages as AbstractIntlMessages,
    namespace: namespace as never,
    timeZone,
    onError: (e) => {
      if (import.meta.env.DEV) console.warn(e.message);
    },
  });
}

export async function getFormatter(arg?: { locale?: string }) {
  return createFormatter({ locale: arg?.locale ?? getIntlState().locale, timeZone });
}

export async function getLocale(): Promise<string> {
  return getIntlState().locale;
}

export async function getMessages(): Promise<AbstractIntlMessages> {
  return getIntlState().messages as AbstractIntlMessages;
}

export async function getNow(): Promise<Date> {
  return new Date();
}

export async function getTimeZone(): Promise<string> {
  return timeZone;
}

export function getRequestConfig<T>(fn: T): T {
  return fn;
}

export function setRequestLocale(_l: string): void {}
export const unstable_setRequestLocale = setRequestLocale;
