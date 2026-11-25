/** Current identity invitations are 32 random bytes, encoded as unpadded base64url. */
export function districtInvitePath(token: unknown): string | null {
  return typeof token === "string" && token.length === 43 && !/[^A-Za-z0-9_-]/.test(token)
    ? "/district-access?token=" + token
    : null;
}

/** Keep account-switch recovery on a single browser route. Extra parameters are refused. */
export function districtInviteReturn(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/district-access?token=")) return null;
  const path = districtInvitePath(value.slice("/district-access?token=".length));
  return path === value ? path : null;
}

export function knownDistrictReturn(value: unknown): boolean {
  return Boolean(districtInviteReturn(value)) ||
    (typeof value === "string" && !/\s/.test(value) && /^\/admin\/district(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(value));
}
