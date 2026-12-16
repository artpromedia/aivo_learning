import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import copy from "./sponsor-words.json";

export type SponsorWords = typeof copy.en;
const catalog: Record<SupportedLocale, SponsorWords> = copy;

export function sponsorWords(locale: string) {
  return catalog[coerceToSupported(locale)];
}
