/**
 * `next/headers` replacement for the browser. Only non-httpOnly cookies are
 * visible here; the sealed session cookie is resolved through /api instead.
 */
import { readCookie } from "./runtime";

interface CookieValue {
  name: string;
  value: string;
}

class BrowserCookies {
  get(name: string): CookieValue | undefined {
    const value = readCookie(name);
    return value === undefined ? undefined : { name, value };
  }
  getAll(): CookieValue[] {
    return document.cookie
      .split(/;\s*/)
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf("=");
        return { name: p.slice(0, i), value: decodeURIComponent(p.slice(i + 1)) };
      });
  }
  has(name: string): boolean {
    return readCookie(name) !== undefined;
  }
  set(name: string, value: string, opts: { path?: string; maxAge?: number; sameSite?: string; httpOnly?: boolean } = {}): void {
    if (opts.httpOnly) return; // cannot be written from the browser; server owns it
    let c = `${name}=${encodeURIComponent(value)}; path=${opts.path ?? "/"}`;
    if (opts.maxAge !== undefined) c += `; max-age=${opts.maxAge}`;
    if (opts.sameSite) c += `; samesite=${opts.sameSite}`;
    document.cookie = c;
  }
  delete(name: string): void {
    document.cookie = `${name}=; path=/; max-age=0`;
  }
}

export async function cookies(): Promise<BrowserCookies> {
  return new BrowserCookies();
}

export async function headers(): Promise<Headers> {
  const h = new Headers();
  if (typeof navigator !== "undefined") h.set("accept-language", (navigator.languages ?? [navigator.language]).join(","));
  h.set("host", window.location.host);
  h.set("user-agent", navigator.userAgent);
  return h;
}

export async function draftMode() {
  return { isEnabled: false };
}
