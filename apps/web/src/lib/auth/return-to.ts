const RETURN_TO_BASE = "https://aivo.invalid";

/**
 * Shared strict same-site `returnTo` validator (AU-21 / 7.2) used by both
 * expired-session redirects (`lib/auth/session.ts`) and post-sign-in redirects
 * (`lib/auth/actions.ts`).
 *
 * Rejects backslashes (raw or percent-encoded `%5C`), any ASCII control or
 * whitespace character before parsing, protocol-relative URLs, external
 * origins, and auth loops; returns `pathname + search + hash` only.
 */
export function sanitizeReturnTo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (/[\\\x00-\x20\x7f]/.test(raw) || /%5c/i.test(raw)) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw, RETURN_TO_BASE);
  } catch {
    return null;
  }
  if (parsed.origin !== RETURN_TO_BASE) return null;
  const pathname = parsed.pathname;
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return null;
  if (
    pathname === "/signin" ||
    pathname.startsWith("/signin/") ||
    pathname === "/signout" ||
    pathname.startsWith("/signout/") ||
    pathname.startsWith("/api/")
  ) {
    return null;
  }
  return `${pathname}${parsed.search}${parsed.hash}`;
}
