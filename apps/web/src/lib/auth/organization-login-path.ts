/** Discovery returns a service path, never an arbitrary browser redirect. */
export function organizationLoginPath(value: unknown): string | null {
  if (typeof value !== "string" || !/^\/api\/sso\/(saml|oidc)\/[a-zA-Z0-9_-]+\/login$/.test(value))
    return null;
  return value;
}
