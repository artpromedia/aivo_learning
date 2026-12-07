/**
 * BFF proxy (M4 wiring) — the single seam between the rebuilt frontend and the migrated services.
 *
 * Browser → `/api/bff/<svc>/<path>` → this handler → the configured microservice base URL.
 * It injects identity context from the session and forwards auth/cookies, so the frontend never
 * holds service URLs or mints tokens in the browser. When a service URL is unconfigured the proxy
 * returns 503 — the surface's caller then falls back to the in-process PGlite backend, so nothing
 * breaks until a surface is explicitly flipped over to the real service.
 *
 * Client headers: only the allowlist in lib/services/bff-headers.ts is forwarded (no client
 * x-tenant-id, x-internal-service, x-service-token, x-forwarded-*, x-aivo-user, and no cookies
 * except identity's refreshToken). `authorization`, `x-aivo-user` / `x-aivo-active-role` and one
 * edge-attributed `x-forwarded-for` hop are set here from the verified session.
 *
 * "View As" sessions are never re-minted, end at their hard expiry (401 IMPERSONATION_EXPIRED)
 * and are read-only (403 IMPERSONATION_READ_ONLY) — lib/auth/impersonation-policy.ts.
 */
import { NextResponse } from "next/server";
import { resolveSession } from "@/lib/auth/session";
import { isImpersonationSessionData } from "@/lib/auth/impersonation-policy";
import { forwardedRequestHeaders } from "@/lib/services/bff-headers";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { bffRouteDecision, GENERIC_PROXY_EXCLUDED, isFixtureRoute, normalizedPathForLog } from "@/lib/services/bff-allowlist";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import { mintServiceToken, verifyServiceToken } from "@/lib/services/auth";
import { childDataGateLearnerId } from "@/lib/services/childDataGates";
import { learnerMessageGate, learnerMessageOf } from "@/lib/services/learnerSafetyGates";
import { screenLearnerMessage, type LearnerSafetyCategory } from "@aivo/aivo-intelligence-contracts";
import { clientIpFromHeaders } from "@/lib/client-ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Upstream response headers every relayed response keeps (caching, range/media metadata + request correlation). */
const CACHE_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "cache-control",
  "etag",
  "last-modified",
  "vary",
  "age",
  "expires",
  "x-request-id",
];

/**
 * The upstream rate-limit contract, relayed ONLY on 429 and 503 so a caller can
 * wait as long as the service asked instead of guessing. Mobile E2E #595 failed
 * on a 429 whose Retry-After this proxy dropped. These are the headers the
 * services' @fastify/rate-limit emits (x-ratelimit-*, and ratelimit-* in its
 * draft-spec mode) plus retry-after, and the x-request-id the observability
 * plugin echoes, which correlates the refusal with the service's own log line.
 * An explicit allowlist: no cookies, no hop-by-hop headers, nothing else.
 */
const RATE_LIMIT_HEADERS = [
  "retry-after",
  "x-ratelimit-limit",
  "x-ratelimit-remaining",
  "x-ratelimit-reset",
  "ratelimit-limit",
  "ratelimit-remaining",
  "ratelimit-reset",
  "x-request-id",
];
const RATE_LIMIT_STATUSES = new Set([429, 503]);

/**
 * Decode the `exp` claim from a JWT (no signature verification — we just need to know if it has
 * already expired). Returns `true` when the token is missing/malformed/expired/about-to-expire,
 * so the caller knows to mint a fresh one. The 30s clock-skew buffer matches the same buffer
 * the service-side jose validator allows.
 */
function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return true;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { exp?: unknown };
    if (typeof payload.exp !== "number") return true;
    return Date.now() / 1000 >= payload.exp - 30;
  } catch {
    return true;
  }
}

/**
 * Read the lowercase `role` claim from an already-verified identity-svc JWT so
 * `x-aivo-active-role` matches the token's actual granted role (e.g. `nonprofit_admin`
 * or `foundation_admin` even when web maps those roles onto the `district_admin` shell).
 */
function readJwtRoleClaim(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { role?: unknown };
    return typeof payload.role === "string" && payload.role.trim() ? payload.role.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

function routeDenied(svc: string, method: string, segments: string[], reason: string): Response {
  // Never the body or query: the path alone (id-like segments masked) is enough to trace a caller.
  console.warn(JSON.stringify({ level: "warn", msg: "bff_route_denied", svc, method, path: normalizedPathForLog(segments), reason }));
  return NextResponse.json(
    { status: "error", error: { code: "NOT_FOUND", message: "Not found", ref: "AIVO-BFF-404" } },
    { status: 404 },
  );
}

async function proxy(req: Request, svc: string, segments: string[]): Promise<Response> {
  // iepCanonical is reachable only through the flag-gated app/api/iep-canonical route
  // — except its staging fixture routes, under the same fixture gate as every service.
  if (GENERIC_PROXY_EXCLUDED.has(svc) && !(isFixtureRoute(svc, segments) && fixtureRequestAllowed(req))) {
    return routeDenied(svc, req.method, segments, "excluded_service");
  }
  const base = serviceBaseUrl(svc);
  if (!base) {
    return NextResponse.json(
      { status: "error", error: { code: "SERVICE_UNCONFIGURED", message: `No URL configured for service "${svc}"`, ref: "AIVO-BFF-503" } },
      { status: 503 },
    );
  }
  // B01: only allowlisted (svc, method, path) tuples are forwarded (lib/services/bff-allowlist.ts).
  const decision = bffRouteDecision(svc, req.method, segments);
  const fixturePassThrough = !decision.allowed && isFixtureRoute(svc, segments) && fixtureRequestAllowed(req);
  if (!decision.allowed && !fixturePassThrough) {
    return routeDenied(svc, req.method, segments, decision.reason);
  }

  const search = new URL(req.url).search;
  const target = buildUpstreamUrl(base, segments, search);

  // Forward an ALLOWLIST of client headers (red team 4 Nov 2026, P1 #4): client-sent
  // x-tenant-id, x-internal-service, x-service-token, x-forwarded-*, x-aivo-user and cookies
  // never reach a service. Identity hints are set below from the verified session only.
  const headers = forwardedRequestHeaders(req.headers, svc);
  // One edge-attributed hop (the rightmost x-forwarded-for entry, appended by the trusted
  // ingress) — the same single hop the server-rendered invitation page sends. Earlier,
  // caller-controlled hops are dropped.
  const clientIp = clientIpFromHeaders(req.headers);
  if (clientIp !== "unknown") headers.set("x-forwarded-for", clientIp);
  // Fixture routes only, and only once fixtureRequestAllowed verified the token (it refuses
  // production): the service checks it again itself.
  const fixtureAuth = req.headers.get("x-fixture-auth");
  if (fixturePassThrough && fixtureAuth) headers.set("x-fixture-auth", fixtureAuth);
  // getSession() now VERIFIES the signed session cookie (F-01) and returns null on
  // any tamper/forgery. So the only way we reach mintServiceToken below is with a
  // cryptographically-verified session — we never mint a service token, nor forward
  // a bearer, derived from an unverified cookie (F-02). A cookieless native client
  // must instead present a Bearer that verifyServiceToken() validates.
  const resolution = await resolveSession();
  if (resolution.impersonationEnded) {
    // The "View As" session reached its hard expiry: the admin's own session is restored for
    // the NEXT request, and nothing is forwarded for the subject (red team 4 Nov 2026, S1).
    return NextResponse.json(
      { status: "error", error: { code: "IMPERSONATION_EXPIRED", message: "View As has ended", ref: "AIVO-BFF-IMP-401" } },
      { status: 401 },
    );
  }
  let session = resolution.session;
  // Cookieless native clients (mobile) present the identity token as a Bearer header instead of the
  // httpOnly session cookie. Verify it with the shared key and treat it as a session, so the same
  // identity injection applies below. An unverified/expired token falls through and is stripped.
  if (!session) {
    const presented = headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (presented) {
      const claims = await verifyServiceToken(presented);
      if (claims) session = { userId: claims.userId, role: claims.role, tenantId: claims.tenantId, accessToken: presented };
    }
  }
  const impersonating = isImpersonationSessionData(session);
  if (impersonating && req.method !== "GET" && req.method !== "HEAD") {
    // View As is read-only for its whole life. The middleware refuses unsafe /api requests
    // first; this is the second wall in front of every service.
    return NextResponse.json(
      { status: "error", error: { code: "IMPERSONATION_READ_ONLY", message: "View As is read-only", ref: "AIVO-BFF-IMP-403" } },
      { status: 403 },
    );
  }
  if (session) {
    headers.set("x-aivo-user", session.userId);
    // Prefer the real identity-svc token from the session (it carries the tenant UUID); fall back
    // to minting a stand-in when (a) the session never had an access token (mock/dev), or (b) the
    // token has already expired. Identity-svc tokens are short-lived (15m) and the session itself
    // is long-lived, so without this refresh authenticated downstream calls would 401 for any user
    // whose tab outlives the original token — exactly the comms-svc / family-svc 401s we saw in
    // prod.
    let token = session.accessToken;
    if (!token || isJwtExpired(token)) {
      // Never for a View As session: an expired impersonation token is never replaced by an
      // ordinary one (mintServiceToken refuses it too).
      token = impersonating ? undefined : ((await mintServiceToken(session)) ?? undefined);
    }
    headers.set("x-aivo-active-role", (token ? readJwtRoleClaim(token) : null) ?? session.role);
    if (token) headers.set("authorization", `Bearer ${token}`);
    else headers.delete("authorization");
  } else {
    headers.delete("authorization"); // never forward an unverified client token
  }

  // Enforce the consent-before-collection gates for child-data writes. The
  // check runs against the web app's consent ledger (the family-managed
  // source of record, mirrored to governance) and fails CLOSED: no verified
  // session, or no active guardian consent for the addressed learner, means
  // the child's responses are never proxied to the collector.
  if (req.method !== "GET" && req.method !== "HEAD") {
    const gatedLearnerId = childDataGateLearnerId(svc, segments);
    if (gatedLearnerId) {
      // Fail CLOSED: without a verified session AND a resolved tenant we cannot
      // check consent, so the child's responses are never proxied.
      if (!session || !session.tenantId) {
        return NextResponse.json(
          { status: "error", error: { code: "UNAUTHORIZED", message: "Sign in to continue", ref: "AIVO-BFF-401" } },
          { status: 401 },
        );
      }
      const { getDb } = await import("@/server/db/client");
      const { hasActiveConsent } = await import("@/server/services/compliance/consent");
      const { learnerExistsInTenant } = await import("@/server/core/scope");
      const db = await getDb();
      // Authorization precedes consent: the gate is only meaningful for a
      // learner in the requester's own tenant. A learner in another tenant is
      // not "unconsented" — it is simply not theirs, so it falls through to the
      // upstream service's authorization, which fails closed with 403/404. This
      // keeps the cross-tenant boundary a pure access decision and never
      // answers a consent prompt about someone else's child.
      if (
        (await learnerExistsInTenant(db, session.tenantId, gatedLearnerId)) &&
        !(await hasActiveConsent(db, session.tenantId, gatedLearnerId))
      ) {
        return NextResponse.json(
          {
            status: "error",
            error: {
              code: "COPPA_CONSENT_REQUIRED",
              message: "A guardian's consent is required before the child's assessment responses can be processed.",
              // Typed next step: the client opens the consent step for this
              // learner instead of retrying (a retry cannot succeed until a
              // guardian records consent).
              action: "record_consent",
              retryable: false,
              learnerId: gatedLearnerId,
              ref: "AIVO-BFF-COPPA-409",
            },
          },
          { status: 409 },
        );
      }
    }
  }

  const init: RequestInit = { method: req.method, headers, redirect: "manual" };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = await req.arrayBuffer();
  }

  // Learner safety route (Profile Visibility & Recap §1, D14 / AG13): the
  // service chats answer safety language with the shared deterministic safe
  // line; the durable adult notification is owned here. Screened locally too,
  // so the category- and language-appropriate safe line still reaches the
  // learner when the service cannot.
  const safetyGate = req.method === "POST" ? learnerMessageGate(svc, segments) : null;
  const learnerMessage = safetyGate ? learnerMessageOf(init.body as ArrayBuffer | undefined) : null;
  const requestLocale = req.headers.get("accept-language")?.split(",")[0]?.trim() || undefined;
  const safetyResult = learnerMessage !== null ? screenLearnerMessage(learnerMessage, { locale: requestLocale }) : null;
  const safetyScreened = safetyResult?.route === "safety_route";
  const serveSafetyLine = async () => {
    const routed = safetyResult as Extract<NonNullable<typeof safetyResult>, { route: "safety_route" }>;
    await escalateSafetyRoute(safetyGate!.channel, learnerMessage!, null, routed.category, routed.lexiconEntryId);
    return NextResponse.json(
      {
        response: routed.reply,
        safetyRoute: true,
        safetyCategory: routed.category,
        language: routed.language,
        resources: routed.resources,
        safetyVersion: routed.version,
      },
      { status: 200 },
    );
  };

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch {
    if (safetyScreened) return serveSafetyLine();
    return NextResponse.json(
      { status: "error", error: { code: "SERVICE_UNREACHABLE", message: `Could not reach "${svc}"`, ref: "AIVO-BFF-502" } },
      { status: 502 },
    );
  }
  if (safetyScreened && upstream.status >= 500) return serveSafetyLine();

  // Pass the upstream response straight through (status + body). Forward content-type plus the
  // cache and range/media headers: this lets per-user reads that explicitly opt in (e.g.
  // `cache-control: private, max-age=30`) be cached by the browser, validators
  // (`etag`/`last-modified`) enable conditional revalidation, `vary` keeps per-identity
  // responses correct, and `content-range` / `accept-ranges` / `content-length` make byte-range
  // video seeking work. Endpoints that don't set `cache-control` upstream stay uncached, so this is
  // additive — caching is opt-in at the service, not a blanket proxy default.
  // A 429/503 additionally keeps the rate-limit contract (RATE_LIMIT_HEADERS).
  const resHeaders = buildRelayedHeaders(upstream);

  // AG1 / EX7: explainer media streams directly from upstream so 3–5 minute MP4s
  // and 206 byte-range slices are never buffered into memory with arrayBuffer().
  if (isExplainerMediaRoute(svc, req.method, segments)) {
    return new NextResponse(upstream.body, { status: upstream.status, headers: resHeaders });
  }

  const body = await upstream.arrayBuffer();
  if (safetyScreened && upstream.ok) {
    // The service served the safe line (or, on an older build, replied anyway):
    // either way the learner used safety language — escalate it with its category.
    const routed = safetyResult as Extract<NonNullable<typeof safetyResult>, { route: "safety_route" }>;
    let learnerId: string | null = null;
    try {
      const json = JSON.parse(Buffer.from(body).toString("utf8")) as { learnerId?: unknown };
      learnerId = typeof json?.learnerId === "string" ? json.learnerId : null;
    } catch {
      learnerId = null;
    }
    await escalateSafetyRoute(safetyGate!.channel, learnerMessage!, learnerId, routed.category, routed.lexiconEntryId);
  }
  // O36: an invitation this user just accepted can add a learner to their
  // family roster. Forget this instance's guardian-sync throttle for them so
  // the next scope check asks family-svc instead of waiting out the 5 s floor
  // or a 60 s per-learner window. Per instance only (see
  // clearGuardianScopeSyncThrottle); never fails the relayed response.
  if (session && upstream.ok && svc === "family" && req.method === "POST") {
    try {
      const sync = await import("@/server/services/family/guardian-scope-sync");
      if (sync.isAcceptedInvitation(svc, req.method, segments, upstream.status, init.body as ArrayBuffer | undefined, body)) {
        sync.clearGuardianScopeSyncThrottle(session.userId);
      }
    } catch {
      /* the throttle then expires on its own schedule */
    }
  }
  return new NextResponse(body, { status: upstream.status, headers: resHeaders });
}

/**
 * Explainer media route (GET /api/learning/lesson-shell|lesson-studio/:sessionId/explainer/media/:renditionId):
 * streamed straight through so byte-range video seeks never buffer the whole file.
 */
function isExplainerMediaRoute(svc: string, method: string, segments: string[]): boolean {
  return (
    svc === "learning" &&
    (method === "GET" || method === "HEAD") &&
    segments.length === 7 &&
    segments[0] === "api" &&
    segments[1] === "learning" &&
    (segments[2] === "lesson-shell" || segments[2] === "lesson-studio") &&
    Boolean(segments[3]) &&
    segments[4] === "explainer" &&
    segments[5] === "media" &&
    Boolean(segments[6])
  );
}

function buildRelayedHeaders(upstream: Response): Headers {
  const resHeaders = new Headers();
  const encoding = upstream.headers.get("content-encoding")?.trim().toLowerCase();
  const hasCompressedEncoding = Boolean(encoding && encoding !== "identity");
  const relayed = RATE_LIMIT_STATUSES.has(upstream.status) ? [...CACHE_HEADERS, ...RATE_LIMIT_HEADERS] : CACHE_HEADERS;
  for (const h of relayed) {
    // fetch() transparently decompresses encoded bodies, so forwarding the
    // upstream compressed content-length would truncate a decompressed payload.
    if (h === "content-length" && hasCompressedEncoding) continue;
    const v = upstream.headers.get(h);
    if (v) resHeaders.set(h, v);
  }
  return resHeaders;
}

/** Record the escalation through the web safety owner; never fails the learner's reply. */
async function escalateSafetyRoute(
  channel: "homework_helper" | "tutor_chat",
  message: string,
  learnerId: string | null,
  safetyCategory?: LearnerSafetyCategory,
  lexiconEntryId?: string,
): Promise<void> {
  try {
    const { getActor } = await import("@/server/core/http");
    const actor = await getActor();
    if (!actor) return;
    const { recordServiceSafetyRoute } = await import("@/server/services/safety/service-safety-route");
    await recordServiceSafetyRoute({
      actor,
      learnerId,
      message,
      channel,
      ...(safetyCategory ? { safetyCategory } : {}),
      ...(lexiconEntryId ? { lexiconEntryId } : {}),
    });
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "bff_safety_route_escalation_error", channel, err: String(err) }));
  }
}

type Ctx = { params: Promise<{ svc: string; path?: string[] }> };
async function handler(req: Request, { params }: Ctx) {
  const { svc, path } = await params;
  return proxy(req, svc, path ?? []);
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
