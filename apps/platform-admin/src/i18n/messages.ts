/**
 * Message loading for the Platform Admin catalogs (apps/platform-admin/messages).
 *
 * English is imported as the BASE and the target locale is deep-merged over it
 * (the help-center pattern), so every key always has an explicit English
 * per-key fallback — a missing or empty translation renders the source string,
 * never a bare key or a runtime error.
 */
import staffSignIn from "./staff-sign-in.json";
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
  const en = deepMerge((await import("../../messages/en.json")).default as Messages, staffSignIn.en);
  if (locale === DEFAULT_LOCALE) return en;
  try {
    const translated = (await import(`../../messages/${locale}.json`)).default as Messages;
    const staffMessages = (staffSignIn as Record<string, Messages>)[locale] ?? {};
    return deepMerge(deepMerge(en, translated), staffMessages);
  } catch {
    return en;
  }
}

/** platformB copy every client island may read (unknown/failure/read-only). */
const SHARED_PLATFORM_B = ["common"] as const;

function pickPlatformB(messages: Messages, namespaces: readonly string[]): Messages {
  const platformB = (messages.platformB as Messages | undefined) ?? {};
  return Object.fromEntries(namespaces.filter((ns) => platformB[ns]).map((ns) => [ns, platformB[ns]]));
}

/**
 * The subset of the catalog serialised to the browser via
 * NextIntlClientProvider. Console, group, and pill labels (`shell.nav`) are
 * localized on the server and reach the client only as role-filtered nav
 * props; the login brand panel (`auth.brand`) is a server component. Neither
 * subtree is sent, so the payload never lists consoles a role cannot open.
 * `shell.nav.items.settings` stays: the client operator menu labels it.
 * Only the shared `platformB.common` copy ships on every route; a console's own
 * namespaces ship through `scopedClientMessages` on that console alone.
 */
export function clientMessages(messages: Messages): Messages {
  const out: Messages = { ...messages };
  delete out.intel;
  const shell = messages.shell as Messages | undefined;
  if (shell) {
    const items = (shell.nav as Messages | undefined)?.items as Messages | undefined;
    out.shell = { ...shell, nav: items?.settings ? { items: { settings: items.settings } } : {} };
  }
  const auth = messages.auth as Messages | undefined;
  if (auth) {
    out.auth = Object.fromEntries(Object.entries(auth).filter(([k]) => k !== "brand"));
  }
  out.platformB = pickPlatformB(messages, SHARED_PLATFORM_B);
  return out;
}

/**
 * The client payload for one console's route segment: the shared subset plus
 * that console's own platformB namespaces. Role-specific copy (job, waitlist,
 * security, billing labels) therefore never reaches the DOM of a role that
 * cannot open the console.
 */
function omitPath(value: unknown, path: readonly string[]): unknown {
  if (!path.length || !value || typeof value !== "object" || Array.isArray(value)) return value;
  const [key, ...remaining] = path;
  const record = value as Messages;
  if (!(key in record)) return value;
  if (!remaining.length) {
    const copy = { ...record };
    delete copy[key];
    return copy;
  }
  const child = omitPath(record[key], remaining);
  return child === record[key] ? value : { ...record, [key]: child };
}

export function scopedClientMessages(
  messages: Messages,
  namespaces: readonly string[],
  omitPaths: readonly string[] = [],
): Messages {
  const out = clientMessages(messages);
  let platformB = pickPlatformB(messages, [...SHARED_PLATFORM_B, ...namespaces]);
  for (const path of omitPaths) {
    platformB = omitPath(platformB, path.split(".")) as Messages;
  }
  out.platformB = platformB;
  return out;
}
