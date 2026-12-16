import copy from "./case-copy.json";

export type IepPresentation = { locale: string; words: typeof copy.en; tab?: string };

export function iepPresentation(locale: string, tab?: string): IepPresentation {
  const code = locale.toLowerCase().split(/[-_]/)[0];
  const language = code && Object.hasOwn(copy, code) ? code as keyof typeof copy : "en";
  // The Arabic samples use Arabic-Indic version numbers. ICU defaults vary by runtime.
  return { locale: language === "ar" ? "ar-u-nu-arab" : language, words: copy[language], tab };
}
