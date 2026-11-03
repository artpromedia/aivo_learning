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
import p5En from "../../../../../../../docs/subject-screens/P5/messages-fragments/en.json";
import p5Ar from "../../../../../../../docs/subject-screens/P5/messages-fragments/ar.json";
import p5De from "../../../../../../../docs/subject-screens/P5/messages-fragments/de.json";
import p5Es from "../../../../../../../docs/subject-screens/P5/messages-fragments/es.json";
import p5Fr from "../../../../../../../docs/subject-screens/P5/messages-fragments/fr.json";
import p5Pt from "../../../../../../../docs/subject-screens/P5/messages-fragments/pt.json";
import p5Hi from "../../../../../../../docs/subject-screens/P5/messages-fragments/hi.json";
import p5Ja from "../../../../../../../docs/subject-screens/P5/messages-fragments/ja.json";
import p5Ko from "../../../../../../../docs/subject-screens/P5/messages-fragments/ko.json";
import p5Zh from "../../../../../../../docs/subject-screens/P5/messages-fragments/zh.json";

const withScience = <T extends typeof en>(p3: T, p5: typeof p5En) => ({
  ...p3,
  learningPatterns: {
    ...p3.learningPatterns,
    science: p5,
  },
});

export const P3_CATALOGS = {
  en: withScience(en, p5En),
  ar: withScience(ar, p5Ar),
  de: withScience(de, p5De),
  es: withScience(es, p5Es),
  fr: withScience(fr, p5Fr),
  pt: withScience(pt, p5Pt),
  hi: withScience(hi, p5Hi),
  ja: withScience(ja, p5Ja),
  ko: withScience(ko, p5Ko),
  zh: withScience(zh, p5Zh),
};
export function P3Messages({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const messages = useMessages();
  const fragment = P3_CATALOGS[locale as keyof typeof P3_CATALOGS] ?? en;
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{
        ...messages,
        learningPatterns: {
          ...(messages.learningPatterns as object),
          ...fragment.learningPatterns,
        },
      }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
