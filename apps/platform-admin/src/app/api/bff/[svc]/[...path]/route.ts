import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { isJwtExpired, mintPlatformServiceToken, mintStepUpToken } from "@/lib/auth/mint";
import { SESSION } from "@/lib/env";
import {
  isAllowedService,
  serviceBaseUrl,
  buildUpstreamUrl,
} from "@/lib/platform-api/service-registry";

/**
 * Platform Admin BFF (§13). Proxies the browser to the PLATFORM namespace of
 * backend services, and is the single place auth is attached to downstream
 * calls. Security properties:
 *   - The actor/role/permissions come from the validated, host-only platform
 *     session cookie — NEVER from a client-provided header.
 *   - Only the platform service registry is reachable; org-only services are
 *     not routable from here.
 *   - The platform audience is re-validated on every call, so a stale/foreign
 *     cookie cannot drive backend mutations.
 *   - `x-step-up-token` is forwarded verbatim for high-risk operations; the
 *     backend (admin-svc/identity-svc) verifies it — the frontend never trusts
 *     a client-asserted step-up.
 *   - Hop-by-hop headers are stripped.
 */

const HOP_BY_HOP = new Set(["host", "connection", "content-length", "transfer-encoding"]);

async function proxy(req: NextRequest, ctx: { params: Promise<{ svc: string; path: string[] }> }) {
  const { svc, path } = await ctx.params;

  // 1. Authn/z from the validated platform session (not from any request header).
  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, {
    audience: SESSION.audience,
    issuer: SESSION.issuer,
  });
  if (!verdict.ok || !session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  // 2. Service must be in the platform registry and configured.
  if (!isAllowedService(svc)) {
    return NextResponse.json({ error: "SERVICE_NOT_ALLOWED" }, { status: 404 });
  }
  const base = serviceBaseUrl(svc);
  if (!base) {
    return NextResponse.json({ error: "SERVICE_UNCONFIGURED" }, { status: 503 });
  }

  const url = buildUpstreamUrl(base, path ?? [], req.nextUrl.search);

  // 3. Build upstream request with server-authoritative identity.
  const headers = new Headers();
  for (const [k, v] of req.headers) {
    if (!HOP_BY_HOP.has(k.toLowerCase())) headers.set(k, v);
  }
  headers.set("x-aivo-user", session.userId);
  headers.set("x-aivo-active-role", session.role);
  headers.set("x-aivo-surface", "platform-admin");
  // identity-svc mints 15m access tokens but the platform session cookie
  // lives 30m. After expiry the page still renders (claim policy still
  // passes — `mfa`/audience/issuer/role are stable) but every BFF→backend
  // call would 401. Re-mint a token from the validated session whenever the
  // stored one is missing or about to expire. Mirrors apps/web's BFF.
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (minted) bearer = minted;
  }
  if (bearer) headers.set("authorization", `Bearer ${bearer}`);
  // Step-up token (high-risk ops). A client-presented token wins; otherwise, if
  // the session carries a live step-up grant (set by /api/auth/step-up), mint a
  // single-purpose token scoped to that grant and forward it. The downstream
  // service verifies the signature + scope independently — the frontend never
  // asserts an unverified step-up.
  const stepUp = req.headers.get("x-step-up-token");
  if (stepUp) {
    headers.set("x-step-up-token", stepUp);
  } else if (typeof session.stepUpUntil === "number" && session.stepUpUntil > Date.now() && session.stepUpScope) {
    const minted = await mintStepUpToken(session.userId, session.stepUpScope, (path ?? []).join("/"));
    if (minted) headers.set("x-step-up-token", minted);
  }

  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();

  try {
    const upstream = await fetch(url, {
      method: req.method,
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    });
    const resHeaders = new Headers();
    for (const [k, v] of upstream.headers) {
      if (!HOP_BY_HOP.has(k.toLowerCase())) resHeaders.set(k, v);
    }
    // Authenticated control-plane responses are never cached at the edge (§15).
    resHeaders.set("cache-control", "no-store, private");
    return new NextResponse(upstream.body, { status: upstream.status, headers: resHeaders });
  } catch {
    return NextResponse.json({ error: "SERVICE_UNREACHABLE" }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
