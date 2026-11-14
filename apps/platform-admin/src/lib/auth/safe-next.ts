/**
 * The console's one rule for "is this an in-app path we may send the browser
 * to after sign-in" (red team 4 Nov 2026, P1 #2).
 *
 * The password door (app/login/login-response.ts) already refused a leading
 * `//` AND any backslash. The SSO start and callback routes had their own,
 * weaker copy that only refused `//`, so `next=/\evil.example` passed it, and
 * `new URL("/\\evil.example", origin)` resolves to https://evil.example/
 * (WHATWG URL parsing treats `\` as `/` for http and https). Both doors now
 * share this check.
 *
 * On top of the original rule it refuses control characters (URL parsing
 * strips tab and newline, so "/\t/evil.example" becomes "//evil.example") and
 * requires that the path still resolves to the origin it was resolved against.
 *
 * Pure and dependency-free: used by route handlers and by the client login form.
 */
export const DEFAULT_NEXT = "/platform";

const MAX_NEXT_LENGTH = 2048;
const PROBE_ORIGIN = "https://platform-admin.invalid";

/** True only for an absolute in-app path that cannot leave the console's origin. */
export function isSafeInAppPath(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_NEXT_LENGTH) return false;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    return new URL(value, PROBE_ORIGIN).origin === PROBE_ORIGIN;
  } catch {
    return false;
  }
}

/** The post-sign-in target: `raw` when it is a safe in-app path, else `fallback`. */
export function safeNextPath(raw: unknown, fallback: string = DEFAULT_NEXT): string {
  return isSafeInAppPath(raw) ? raw : fallback;
}
