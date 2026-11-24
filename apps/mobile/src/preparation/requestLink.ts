// HTTPS messages open this same path in the web app when no native app is installed.
// Never put the token in a persisted navigation stack, diagnostic breadcrumb or analytics event.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export function requestToken(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(
      url.startsWith("/") && !url.startsWith("//")
        ? "https://app.aivolearning.com" + url
        : url,
    );
    if (u.username || u.password || u.port || u.hash || u.search) return null;
    if (u.protocol === "https:" && u.hostname !== "app.aivolearning.com")
      return null;
    if (u.protocol === "aivo:" && u.hostname !== "assessment-request")
      return null;
    if (u.protocol !== "https:" && u.protocol !== "aivo:") return null;
    const path =
      u.protocol === "aivo:" ? "/" + u.hostname + u.pathname : u.pathname;
    const m = /^\/assessment-request\/([^/]+)\/?$/.exec(path);
    return m && TOKEN.test(m[1]) ? m[1] : null;
  } catch {
    return null;
  }
}
export function validHeld(
  value: unknown,
  now = Date.now(),
): value is { token: string; at: number } {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.token === "string" &&
    TOKEN.test(v.token) &&
    typeof v.at === "number" &&
    v.at <= now &&
    now - v.at < 20 * 60 * 1000
  );
}
