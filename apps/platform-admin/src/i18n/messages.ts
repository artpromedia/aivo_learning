/**
 * Message loading for the Platform Admin catalogs (apps/platform-admin/messages).
 *
 * English is imported as the BASE and the target locale is deep-merged over it
 * (the help-center pattern), so every key always has an explicit English
 * per-key fallback — a missing or empty translation renders the source string,
 * never a bare key or a runtime error.
 */
import { DEFAULT_LOCALE, type SupportedLocale } from "@aivo/i18n-contract";

export type Messages = Record<string, unknown>;

/** Deep-merge `over` onto `base`; skips empty/nullish overrides so untranslated
 *  keys keep the English source. Objects merge recursively; scalars replace. */
export function deepMerge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    if (v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)) {
      out[k] = deepMerge(b as Messages, v as Messages);
    } else if (v !== undefined && v !== null && v !== "") {
      out[k] = v;
    }
  }
  return out;
}

/** Load a locale's UI messages, deep-merged over English. */
export async function loadMessages(locale: SupportedLocale): Promise<Messages> {
  const en = (await import("../../messages/en.json")).default as Messages;
  if (locale === DEFAULT_LOCALE) return en;
  try {
    const translated = (await import(`../../messages/${locale}.json`)).default as Messages;
    return deepMerge(en, translated);
  } catch {
    return en;
  }
}

/**
 * The subset of the catalog serialised to the browser via
 * NextIntlClientProvider. Console, group, and pill labels (`shell.nav`) are
 * localized on the server and reach the client only as role-filtered nav
 * props; the login brand panel (`auth.brand`) is a server component. Neither
 * subtree is sent, so the payload never lists consoles a role cannot open.
 * `shell.nav.items.settings` stays: the client operator menu labels it.
 */
export function clientMessages(messages: Messages): Messages {
  const out: Messages = { ...messages };
  const shell = messages.shell as Messages | undefined;
  if (shell) {
    const items = (shell.nav as Messages | undefined)?.items as Messages | undefined;
    out.shell = { ...shell, nav: items?.settings ? { items: { settings: items.settings } } : {} };
  }
  const auth = messages.auth as Messages | undefined;
  if (auth) {
    out.auth = Object.fromEntries(Object.entries(auth).filter(([k]) => k !== "brand"));
  }
  return out;
}
