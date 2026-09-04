/**
 * Pre-rendered live-region sentences for the language picker, one per locale.
 *
 * The accessibility contract (unified language brief §6) is that a completed
 * change is announced ONCE, in the NEW language, naming the new language — and
 * a failed change ONCE, in the OLD language. The client can only interpolate
 * strings for its CURRENT locale, so the server builds the full cross-locale
 * map from the catalogs (each locale's own `language.switcher.announce*`
 * sentence with its native name from the contract registry already applied)
 * and hands it to the client wrapper as data. Ten short strings — no client
 * catalog bloat.
 */
import {
  LOCALE_NATIVE_NAMES,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import { loadMessages, type Messages } from "./messages";

export interface LanguageAnnouncements {
  /** Success sentence, IN locale X, announcing X. Keyed by the NEW locale. */
  changed: Record<SupportedLocale, string>;
  /** Failure sentence, IN locale X, naming X as still current. Keyed by the OLD locale. */
  failed: Record<SupportedLocale, string>;
}

function switcherString(messages: Messages, key: string): string {
  const language = messages.language as Record<string, Record<string, string>> | undefined;
  return language?.switcher?.[key] ?? "";
}

export async function languageAnnouncements(): Promise<LanguageAnnouncements> {
  const changed = {} as Record<SupportedLocale, string>;
  const failed = {} as Record<SupportedLocale, string>;
  await Promise.all(
    SUPPORTED_LOCALES.map(async (tag) => {
      const messages = await loadMessages(tag);
      const native = LOCALE_NATIVE_NAMES[tag];
      changed[tag] = switcherString(messages, "announceChanged").replaceAll("{locale}", native);
      failed[tag] = switcherString(messages, "announceFailed").replaceAll("{locale}", native);
    }),
  );
  return { changed, failed };
}
