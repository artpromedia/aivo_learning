/**
 * A stateful Google Classroom + Google OAuth token endpoint at the HTTP
 * boundary, for the real-Postgres connector suites.
 *
 * Only the provider is simulated. The connection rows, credential envelopes,
 * advisory locks, sync logs and imported data are real Postgres state, and
 * the code under test is the production route, runner and queue handler.
 * The stand-in keeps the provider rules those paths depend on:
 *
 *   - an access token is honoured only while it is in `validAccessTokens`
 *     (anything else is a 401, which the adapter maps to REAUTH_REQUIRED);
 *   - a refresh token is SINGLE-USE, like a rotating Google grant: the first
 *     exchange mints the configured grant and consumes the token, and any
 *     later exchange (or an unknown token) is `400 invalid_grant`;
 *   - every request is recorded, and a request to any other host is recorded
 *     as unexpected (answered 404) so a suite can prove nothing else left
 *     the process.
 *
 * Install it with `vi.stubGlobal("fetch", provider.fetch)`: the queue
 * handler and the HTTP routes call the provider through the global fetch.
 */

export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const CLASSROOM_BASE = "https://classroom.googleapis.com/v1";

export interface MintedGrant {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds: number;
}

export interface TokenRequestRecord {
  refreshToken: string;
  clientId: string;
  outcome: "granted" | "invalid_grant";
}

export interface ProviderRequestRecord {
  method: string;
  path: string;
  authorization: string;
  status: number;
}

export interface FakeGoogleProvider {
  validAccessTokens: Set<string>;
  refreshGrants: Map<string, MintedGrant>;
  courses: Array<Record<string, unknown>>;
  tokenRequests: TokenRequestRecord[];
  providerRequests: ProviderRequestRecord[];
  unexpected: string[];
  /**
   * Hold every token-endpoint response until `release()` is called.
   * `requested` resolves when the first held request arrives, so a test
   * can choreograph a second worker while the first one is mid-refresh.
   */
  holdTokenResponses(): { requested: Promise<void>; release: () => void };
  fetch: typeof fetch;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function headerOf(init: RequestInit | undefined, name: string): string {
  const headers = init?.headers as Record<string, string> | Headers | undefined;
  if (!headers) return "";
  if (typeof (headers as Headers).get === "function") return (headers as Headers).get(name) ?? "";
  const record = headers as Record<string, string>;
  const key = Object.keys(record).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(record[key]) : "";
}

export function createFakeGoogleProvider(opts: { clientId: string }): FakeGoogleProvider {
  let hold: { requested: () => void; gate: Promise<void> } | null = null;

  const provider: FakeGoogleProvider = {
    validAccessTokens: new Set(),
    refreshGrants: new Map(),
    courses: [],
    tokenRequests: [],
    providerRequests: [],
    unexpected: [],
    holdTokenResponses() {
      let requested!: () => void;
      const requestedP = new Promise<void>((resolve) => (requested = resolve));
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      hold = { requested, gate };
      return {
        requested: requestedP,
        release: () => {
          hold = null;
          release();
        },
      };
    },
    fetch: (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const method = String(init?.method ?? "GET").toUpperCase();

      if (url.href === GOOGLE_TOKEN_URL && method === "POST") {
        const form = new URLSearchParams(String(init?.body ?? ""));
        const refreshToken = form.get("refresh_token") ?? "";
        const clientId = form.get("client_id") ?? "";
        const pending = hold;
        if (pending) {
          pending.requested();
          await pending.gate;
        }
        const grant = clientId === opts.clientId && form.get("grant_type") === "refresh_token"
          ? provider.refreshGrants.get(refreshToken)
          : undefined;
        if (!grant) {
          provider.tokenRequests.push({ refreshToken, clientId, outcome: "invalid_grant" });
          return json(400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
        }
        // Single-use: a rotating grant's refresh token is spent by its first exchange.
        provider.refreshGrants.delete(refreshToken);
        provider.validAccessTokens.add(grant.accessToken);
        provider.tokenRequests.push({ refreshToken, clientId, outcome: "granted" });
        return json(200, {
          access_token: grant.accessToken,
          ...(grant.refreshToken ? { refresh_token: grant.refreshToken } : {}),
          expires_in: grant.expiresInSeconds,
          token_type: "Bearer",
        });
      }

      if (url.href.startsWith(`${CLASSROOM_BASE}/`)) {
        const path = url.pathname.replace(/^\/v1/, "");
        const authorization = headerOf(init, "authorization");
        const bearer = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
        const record = (status: number) => provider.providerRequests.push({ method, path, authorization, status });
        if (!provider.validAccessTokens.has(bearer)) {
          record(401);
          return json(401, { error: { code: 401, status: "UNAUTHENTICATED", message: "Request had invalid authentication credentials." } });
        }
        if (method === "GET" && path === "/courses") {
          record(200);
          return json(200, { courses: provider.courses });
        }
        if (method === "DELETE" && path.startsWith("/registrations/")) {
          record(200);
          return json(200, {});
        }
        record(404);
        return json(404, { error: { code: 404, status: "NOT_FOUND" } });
      }

      provider.unexpected.push(`${method} ${url.href}`);
      return json(404, { error: "unexpected outbound request in a real-Postgres connector suite" });
    }) as typeof fetch,
  };
  return provider;
}
