/**
 * Provider-specific OAuth mechanics that the shared connector OAuth flow
 * cannot express with one static config per connector.
 *
 *   * Canvas — every district runs its own Canvas instance and issues its
 *     own Developer Key, so the authorize/token endpoints and the client
 *     credentials are PER CONNECTION (`https://<instance>/login/oauth2/*`).
 *   * Clever — the token endpoint authenticates the app with HTTP Basic
 *     (client id : client secret), and the code-exchange token is a user
 *     (SSO) token that cannot read district rosters. District-wide Secure
 *     Sync needs the district-app token, discovered through
 *     `GET https://clever.com/oauth/tokens?district=<id>` (Basic auth).
 *     Clever's guidance is to store the district id / district-app token,
 *     never the individual SSO bearer token.
 */

export type TokenClientAuth = "body" | "basic";

export interface ProviderOAuthConfig {
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
  clientId: string;
  clientSecret: string;
  apiBase?: string;
  /** How the app authenticates to the token endpoint (default "body"). */
  tokenAuth?: TokenClientAuth;
  /** Extra authorize-URL params (e.g. Google's offline access). */
  extraAuthParams?: Record<string, string>;
}

type FetchLike = typeof fetch;

export const CLEVER_API_BASE = "https://api.clever.com/v3.0";
export const CLEVER_TOKENS_URL = "https://clever.com/oauth/tokens";

/** Normalize a district-supplied Canvas instance URL to its https origin. */
export function canvasInstanceOrigin(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Per-connection Canvas OAuth2 config. Client credentials come from the
 * connection's encrypted credentials; the instance from its config.
 */
export function canvasOAuthConfig(
  connectionConfig: unknown,
  creds: unknown,
): ProviderOAuthConfig | null {
  const origin = canvasInstanceOrigin((connectionConfig as { canvasUrl?: unknown } | null)?.canvasUrl);
  const c = (creds ?? {}) as { clientId?: unknown; clientSecret?: unknown };
  if (!origin || typeof c.clientId !== "string" || typeof c.clientSecret !== "string") return null;
  if (!c.clientId || !c.clientSecret) return null;
  return {
    authUrl: `${origin}/login/oauth2/auth`,
    tokenUrl: `${origin}/login/oauth2/token`,
    scopes: [],
    clientId: c.clientId,
    clientSecret: c.clientSecret,
    apiBase: origin,
    tokenAuth: "body",
  };
}

function basicAuthorization(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

/** Build a token-endpoint request honoring the provider's client-auth style. */
export function tokenRequestInit(
  config: Pick<ProviderOAuthConfig, "clientId" | "clientSecret" | "tokenAuth">,
  params: Record<string, string>,
): RequestInit {
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  const body = new URLSearchParams(params);
  if (config.tokenAuth === "basic") {
    headers.Authorization = basicAuthorization(config.clientId, config.clientSecret);
  } else {
    body.set("client_id", config.clientId);
    body.set("client_secret", config.clientSecret);
  }
  return { method: "POST", headers, body, signal: AbortSignal.timeout(15_000) };
}

export class CleverDistrictGrantError extends Error {
  constructor(
    public readonly code:
      | "clever_identity_failed"
      | "clever_district_unknown"
      | "clever_tokens_lookup_failed"
      | "clever_district_not_authorized",
    message: string,
  ) {
    super(message);
    this.name = "CleverDistrictGrantError";
  }
}

/** Read the district id for the signed-in Clever user (`/me` with the SSO token). */
export async function cleverDistrictIdForUser(
  ssoAccessToken: string,
  fetchImpl: FetchLike = fetch,
): Promise<string> {
  const res = await fetchImpl(`${CLEVER_API_BASE}/me`, {
    headers: { Authorization: `Bearer ${ssoAccessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new CleverDistrictGrantError("clever_identity_failed", `Clever /me failed: ${res.status}`);
  const body = (await res.json().catch(() => null)) as { data?: { district?: unknown } } | null;
  const district = body?.data?.district;
  if (typeof district !== "string" || district.length === 0) {
    throw new CleverDistrictGrantError("clever_district_unknown", "Clever /me returned no district id");
  }
  return district;
}

/**
 * Look up the active district-app token for a district. Clever returns the
 * CURRENT token here, so re-resolving at sync time survives token rotation.
 */
export async function cleverDistrictAppToken(
  districtId: string,
  client: { clientId: string; clientSecret: string },
  fetchImpl: FetchLike = fetch,
): Promise<string> {
  const url = `${CLEVER_TOKENS_URL}?district=${encodeURIComponent(districtId)}`;
  const res = await fetchImpl(url, {
    headers: { Authorization: basicAuthorization(client.clientId, client.clientSecret) },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new CleverDistrictGrantError("clever_tokens_lookup_failed", `Clever token lookup failed: ${res.status}`);
  }
  const body = (await res.json().catch(() => null)) as { data?: unknown } | null;
  const rows = Array.isArray(body?.data) ? (body!.data as Array<Record<string, any>>) : [];
  const match = rows.find(
    (row) =>
      typeof row?.access_token === "string" &&
      row.access_token.length > 0 &&
      (row.owner == null || (row.owner?.type === "district" && String(row.owner?.id) === districtId)),
  );
  if (!match) {
    throw new CleverDistrictGrantError(
      "clever_district_not_authorized",
      "This Clever district has not authorized the AIVO application",
    );
  }
  return String(match.access_token);
}

/** Resolve the district grant from an OAuth code-exchange (SSO) token. */
export async function resolveCleverDistrictGrant(
  ssoAccessToken: string,
  client: { clientId: string; clientSecret: string },
  fetchImpl: FetchLike = fetch,
): Promise<{ districtId: string; districtToken: string }> {
  const districtId = await cleverDistrictIdForUser(ssoAccessToken, fetchImpl);
  const districtToken = await cleverDistrictAppToken(districtId, client, fetchImpl);
  return { districtId, districtToken };
}

/**
 * The bearer token Clever district sync must use. Prefers a fresh lookup by
 * the stored district id (handles rotation); falls back to the stored
 * district-app token. Never falls back to an SSO user token.
 */
export async function cleverSyncToken(
  creds: { districtId?: unknown; districtToken?: unknown },
  client: { clientId: string; clientSecret: string },
  fetchImpl: FetchLike = fetch,
): Promise<string> {
  const districtId = typeof creds.districtId === "string" ? creds.districtId : "";
  if (districtId && client.clientId && client.clientSecret) {
    try {
      return await cleverDistrictAppToken(districtId, client, fetchImpl);
    } catch (err) {
      if (err instanceof CleverDistrictGrantError && err.code === "clever_district_not_authorized") throw err;
      // Lookup transport failure: the stored token (if any) still drives this run.
    }
  }
  if (typeof creds.districtToken === "string" && creds.districtToken.length > 0) return creds.districtToken;
  throw new CleverDistrictGrantError(
    "clever_district_not_authorized",
    "Clever connection has no district-app token — reconnect Clever",
  );
}
