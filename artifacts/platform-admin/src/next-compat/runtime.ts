/**
 * Client runtime state that replaces the Next.js request context for the
 * Platform Admin port: the active locale + messages (next-intl), and the
 * control-flow signals (redirect / notFound) that former server components
 * throw. Locale resolution mirrors src/i18n/request.ts exactly (cookie-only,
 * no locale-prefixed routes): `aivo_admin_locale` cookie -> Accept-Language
 * (navigator.languages) -> English.
 */
import type { SupportedLocale } from "@aivo/i18n-contract";
import { ADMIN_LOCALE_COOKIE, resolveAdminLocale } from "@/i18n/config";
import { loadMessages } from "@/i18n/messages";

type Messages = Record<string, unknown>;

export function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name.replace(/[-.]/g, "\\$&")}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : undefined;
}

export function resolveLocale(): SupportedLocale {
  const accept = typeof navigator !== "undefined" ? (navigator.languages ?? [navigator.language]).join(",") : null;
  return resolveAdminLocale(readCookie(ADMIN_LOCALE_COOKIE) ?? null, accept);
}

interface IntlState {
  locale: SupportedLocale;
  messages: Messages;
  version: number;
}

let state: IntlState = { locale: "en" as SupportedLocale, messages: {}, version: 0 };
const listeners = new Set<() => void>();

export function getIntlState(): IntlState {
  return state;
}

export function subscribeIntl(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function activateLocale(locale: SupportedLocale): Promise<void> {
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
