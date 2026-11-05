/**
 * Post-sign-in redirect target (red team 4 Nov 2026, P1 #2).
 *
 * The old check only refused a leading `//`, so `next=/\evil.example`
 * passed it, and `new URL("/\\evil.example", origin)` resolves to
 * https://evil.example/ (WHATWG URL parsing treats `\` as `/` for http(s)).
 * The same rules as web's lti/session `sanitizeNext`, plus control
 * characters, plus a final check that the path resolves to our own origin.
 */
export const DEFAULT_NEXT = "/platform";

const PROBE_ORIGIN = "https://platform-admin.invalid";

export function safeNextPath(raw: string | null | undefined, fallback: string = DEFAULT_NEXT): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  // Tabs and newlines are stripped by URL parsing ("/\t/evil" becomes "//evil").
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  try {
    const resolved = new URL(raw, PROBE_ORIGIN);
    if (resolved.origin !== PROBE_ORIGIN) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}
