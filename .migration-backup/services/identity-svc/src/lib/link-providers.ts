/**
 * Account-link provider registry + ID-token verification (PR3-P1-06).
 *
 * Providers a signed-in user may link to their AIVO account. Linking uses the
 * ID-token POST flow: the browser obtains an id_token from the provider SDK
 * (Google Identity Services / MSAL / Apple JS) and the server verifies it
 * here — issuer, audience (our client id), expiry, signature — before any
 * link is written. Verification is fail-closed: an unconfigured provider
 * client id refuses in production, and every parse/claims failure throws.
 */
import * as jose from "jose";

export const LINK_PROVIDERS = {
  google: {
    label: "Google",
    issuer: "https://accounts.google.com",
    scopes: ["openid", "email", "profile"],
    clientIdEnv: "GOOGLE_CLIENT_ID",
  },
  microsoft: {
    label: "Microsoft Entra ID",
    issuer: "https://login.microsoftonline.com/common/v2.0",
    scopes: ["openid", "email", "profile"],
    clientIdEnv: "MICROSOFT_CLIENT_ID",
  },
  apple: {
    label: "Apple",
    issuer: "https://appleid.apple.com",
    scopes: ["openid", "email", "name"],
    clientIdEnv: "APPLE_CLIENT_ID",
  },
} as const;

export type LinkProvider = keyof typeof LINK_PROVIDERS;

export function isLinkProvider(x: string): x is LinkProvider {
  return x in LINK_PROVIDERS;
}

export function providerConfigured(provider: LinkProvider): boolean {
  return Boolean(process.env[LINK_PROVIDERS[provider].clientIdEnv]);
}

export interface VerifiedExternalIdentity {
  externalId: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
}

export interface FetchLike {
  (url: string, init?: RequestInit): Promise<Response>;
}

export interface VerifyOptions {
  /** Injectable transport (google tokeninfo). */
  fetchImpl?: FetchLike;
  /** Injectable JWKS resolver (microsoft/apple) for tests. */
  jwks?: Parameters<typeof jose.jwtVerify>[1];
  /** Clock reference for tests. */
  currentDate?: Date;
}

const JWKS_URLS: Record<string, string> = {
  microsoft: "https://login.microsoftonline.com/common/discovery/v2.0/keys",
  apple: "https://appleid.apple.com/auth/keys",
};

const remoteJwksCache = new Map<string, ReturnType<typeof jose.createRemoteJWKSet>>();
function remoteJwks(provider: LinkProvider) {
  let set = remoteJwksCache.get(provider);
  if (!set) {
    set = jose.createRemoteJWKSet(new URL(JWKS_URLS[provider]!));
    remoteJwksCache.set(provider, set);
  }
  return set;
}

function requiredClientId(provider: LinkProvider): string {
  const id = process.env[LINK_PROVIDERS[provider].clientIdEnv];
  if (!id) {
    throw new Error(`${LINK_PROVIDERS[provider].clientIdEnv} is not configured — cannot verify ${provider} tokens`);
  }
  return id;
}

/** Google: verify through the tokeninfo endpoint (same contract as the
 *  existing /api/auth/google login flow). */
async function verifyGoogleIdToken(idToken: string, opts: VerifyOptions): Promise<VerifiedExternalIdentity> {
  const clientId = requiredClientId("google");
  const fetchImpl = opts.fetchImpl ?? fetch;
  const res = await fetchImpl(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!res.ok) throw new Error(`google tokeninfo rejected the token (HTTP ${res.status})`);
  const info = (await res.json()) as Record<string, string>;
  if (info.aud !== clientId) throw new Error("google token audience mismatch");
  if (info.iss !== "https://accounts.google.com" && info.iss !== "accounts.google.com") {
    throw new Error("google token issuer mismatch");
  }
  const now = (opts.currentDate ?? new Date()).getTime() / 1000;
  if (Number(info.exp) < now) throw new Error("google token expired");
  if (!info.sub) throw new Error("google token missing sub");
  return {
    externalId: info.sub,
    email: info.email ?? null,
    emailVerified: info.email_verified === "true",
    displayName: info.name ?? null,
  };
}

/** Microsoft / Apple: verify signature + audience against the provider JWKS. */
async function verifyJwksIdToken(
  provider: "microsoft" | "apple",
  idToken: string,
  opts: VerifyOptions,
): Promise<VerifiedExternalIdentity> {
  const clientId = requiredClientId(provider);
  const jwks = opts.jwks ?? remoteJwks(provider);
  const { payload } = await jose.jwtVerify(idToken, jwks, {
    audience: clientId,
    currentDate: opts.currentDate,
  });
  const iss = String(payload.iss ?? "");
  if (provider === "apple" && iss !== "https://appleid.apple.com") {
    throw new Error("apple token issuer mismatch");
  }
  if (provider === "microsoft" && !/^https:\/\/login\.microsoftonline\.com\/[^/]+\/v2\.0$/.test(iss)) {
    throw new Error("microsoft token issuer mismatch");
  }
  if (!payload.sub) throw new Error(`${provider} token missing sub`);
  const email = typeof payload.email === "string" ? payload.email : null;
  const emailVerified =
    payload.email_verified === true ||
    payload.email_verified === "true" ||
    // Entra v2 tokens omit email_verified; `xms_edov` (email-domain-owner-
    // verified) or a `preferred_username` matching the email is the signal.
    (provider === "microsoft" && (payload as Record<string, unknown>).xms_edov === true);
  return {
    externalId: String(payload.sub),
    email,
    emailVerified: Boolean(emailVerified),
    displayName: typeof payload.name === "string" ? payload.name : null,
  };
}

/** Verify a provider ID token and extract the external identity. Throws on
 *  every failure — a link is only ever written for a verified token. */
export async function verifyLinkIdToken(
  provider: LinkProvider,
  idToken: string,
  opts: VerifyOptions = {},
): Promise<VerifiedExternalIdentity> {
  if (provider === "google") return verifyGoogleIdToken(idToken, opts);
  return verifyJwksIdToken(provider, idToken, opts);
}
