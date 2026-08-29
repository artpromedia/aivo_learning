/**
 * Diacritic- and case-insensitive fold for language search, so "espanol" finds "Español" and
 * "العربية" matches with or without tashkeel. Mirrors apps/web's LanguageSwitcher fold — one
 * behavior, asserted by the shared test suite in each consuming app.
 */
export const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[̀-ًͯ-ْ]/g, "")
    .toLowerCase();

import type { LocaleOption } from "@aivo/i18n-contract";

/** Filter options by a folded query against native name, display name, and tag. */
export function filterOptions(options: readonly LocaleOption[], query: string): LocaleOption[] {
  if (!query) return [...options];
  const q = fold(query);
  return options.filter(
    (o) =>
      fold(o.nativeName).includes(q) ||
      fold(o.displayName).includes(q) ||
      o.tag.toLowerCase().includes(q),
  );
}
