"use client";
import type { ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import en from "../../../../../../../docs/subject-screens/P3/messages-fragments/en.json";
import ar from "../../../../../../../docs/subject-screens/P3/messages-fragments/ar.json";
import de from "../../../../../../../docs/subject-screens/P3/messages-fragments/de.json";
import es from "../../../../../../../docs/subject-screens/P3/messages-fragments/es.json";
import fr from "../../../../../../../docs/subject-screens/P3/messages-fragments/fr.json";
import pt from "../../../../../../../docs/subject-screens/P3/messages-fragments/pt.json";
import hi from "../../../../../../../docs/subject-screens/P3/messages-fragments/hi.json";
import ja from "../../../../../../../docs/subject-screens/P3/messages-fragments/ja.json";
import ko from "../../../../../../../docs/subject-screens/P3/messages-fragments/ko.json";
import zh from "../../../../../../../docs/subject-screens/P3/messages-fragments/zh.json";

export const P3_CATALOGS = { en, ar, de, es, fr, pt, hi, ja, ko, zh };
export function P3Messages({children}: {children: ReactNode}) {
  const locale = useLocale();
  const messages = useMessages();
  const fragment = P3_CATALOGS[locale as keyof typeof P3_CATALOGS] ?? en;
  return <NextIntlClientProvider locale={locale} messages={{ ...messages, learningPatterns: { ...(messages.learningPatterns as object), ...fragment.learningPatterns } }}>{children}</NextIntlClientProvider>;
}
