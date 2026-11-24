/** An origin-relative route for a 32-byte, base64url-encoded request capability. */
export function privateRequestPath(token: unknown): string | null {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token)
    ? "/assessment-request/" + token
    : null;
}
export function privateRequestReturn(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/assessment-request/"))
    return null;
  const path = privateRequestPath(value.slice("/assessment-request/".length));
  return path === value ? path : null;
}
