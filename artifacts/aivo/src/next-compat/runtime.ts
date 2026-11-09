/**
 * Client runtime state that replaces the Next.js request context:
 * the active locale + messages (next-intl), the current route params, and
 * the control-flow signals (redirect / notFound) that server components throw.
 */
import { defaultLocale, isValidLocale, LOCALE_COOKIE, type Locale } from "@/i18n/config";

type Messages = Record<string, unknown>;

const catalogs = import.meta.glob<{ default: Messages }>("../../messages/*.json");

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

async function loadCatalog(locale: string): Promise<Messages | null> {
  const loader = catalogs[`../../messages/${locale}.json`];
  if (!loader) return null;
  return (await loader()).default;
}

export async function loadMessages(locale: Locale): Promise<Messages> {
  const en = (await loadCatalog(defaultLocale)) ?? {};
  if (locale === defaultLocale) return en;
  const tr = await loadCatalog(locale);
  return tr ? deepMerge(en, tr) : en;
}

export function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name.replace(/[-.]/g, "\\$&")}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : undefined;
}

/** Locale prefix in a pathname ("/es/how-it-works" -> "es"), never the default locale. */
export function localeFromPath(pathname: string): Locale | null {
  const seg = pathname.split("/")[1]?.toLowerCase() ?? "";
  return seg && isValidLocale(seg) ? seg : null;
}

/** Same precedence as the server: URL prefix -> cookie -> Accept-Language (navigator) -> English. */
export function resolveLocale(pathname: string): Locale {
  const fromPath = localeFromPath(pathname);
  if (fromPath) return fromPath;
  const cookie = readCookie(LOCALE_COOKIE)?.toLowerCase().split(/[-_]/)[0];
  if (cookie && isValidLocale(cookie)) return cookie;
  for (const lang of typeof navigator !== "undefined" ? navigator.languages ?? [] : []) {
    const base = lang.toLowerCase().split("-")[0];
    if (isValidLocale(base)) return base;
  }
  return defaultLocale;
}

interface IntlState {
  locale: Locale;
  messages: Messages;
  version: number;
}

let state: IntlState = { locale: defaultLocale, messages: {}, version: 0 };
const listeners = new Set<() => void>();

export function getIntlState(): IntlState {
  return state;
}

export function subscribeIntl(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function activateLocale(locale: Locale): Promise<void> {
  const messages = await loadMessages(locale);
  state = { locale, messages, version: state.version + 1 };
  listeners.forEach((l) => l());
}

/* ---------------- Control-flow signals ---------------- */

export class RedirectSignal extends Error {
  constructor(public url: string, public replace = true) {
    super(`NEXT_REDIRECT:${url}`);
  }
}

export class NotFoundSignal extends Error {
  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

export function isRedirectSignal(e: unknown): e is RedirectSignal {
  return e instanceof RedirectSignal;
}

export function isNotFoundSignal(e: unknown): e is NotFoundSignal {
  return e instanceof NotFoundSignal;
}

/* ---------------- Refresh bus (router.refresh) ---------------- */

let refreshVersion = 0;
const refreshListeners = new Set<() => void>();

export function getRefreshVersion(): number {
  return refreshVersion;
}

export function subscribeRefresh(fn: () => void): () => void {
  refreshListeners.add(fn);
  return () => refreshListeners.delete(fn);
}

export function triggerRefresh(): void {
  refreshVersion += 1;
  refreshListeners.forEach((l) => l());
}
