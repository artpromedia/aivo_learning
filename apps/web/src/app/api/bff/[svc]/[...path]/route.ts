/**
 * BFF proxy (M4 wiring) — the single seam between the rebuilt frontend and the migrated services.
 *
 * Browser → `/api/bff/<svc>/<path>` → this handler → the configured microservice base URL.
 * It injects identity context from the session and forwards auth/cookies, so the frontend never
 * holds service URLs or mints tokens in the browser. When a service URL is unconfigured the proxy
 * returns 503 — the surface's caller then falls back to the in-process PGlite backend, so nothing
 * breaks until a surface is explicitly flipped over to the real service.
 *
 * NOTE: full service auth mints a signed JWT (identity-svc/sso). Until that's wired, this forwards
 * any incoming `authorization`/cookies and adds `x-aivo-user`/`x-aivo-active-role` hints — enough
 * for unauthenticated/health routes and local dev against a service started with shared secrets.
 */
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { mintServiceToken, verifyServiceToken } from "@/lib/services/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOP_BY_HOP = new Set(["host", "connection", "content-length", "transfer-encoding"]);

async function proxy(req: Request, svc: string, segments: string[]): Promise<Response> {
  const base = serviceBaseUrl(svc);
  if (!base) {
    return NextResponse.json(
      { status: "error", error: { code: "SERVICE_UNCONFIGURED", message: `No URL configured for service "${svc}"`, ref: "AIVO-BFF-503" } },
      { status: 503 },
    );
  }

  const search = new URL(req.url).search;
  const target = buildUpstreamUrl(base, segments, search);

  // Forward most headers; drop hop-by-hop. Inject identity hints from the session.
  const headers = new Headers();
  req.headers.forEach((v, k) => { if (!HOP_BY_HOP.has(k.toLowerCase())) headers.set(k, v); });
  let session = await getSession();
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
  if (session) {
    headers.set("x-aivo-user", session.userId);
    headers.set("x-aivo-active-role", session.role);
    // Prefer the real identity-svc token from the session (it carries the tenant UUID); fall back
    // to minting a stand-in for the mock/dev session so authenticated routes still work locally.
    const token = session.accessToken ?? (await mintServiceToken(session));
    if (token) headers.set("authorization", `Bearer ${token}`);
    else headers.delete("authorization");
  } else {
    headers.delete("authorization"); // never forward an unverified client token
  }

  const init: RequestInit = { method: req.method, headers, redirect: "manual" };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = await req.arrayBuffer();
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch {
    return NextResponse.json(
      { status: "error", error: { code: "SERVICE_UNREACHABLE", message: `Could not reach "${svc}"`, ref: "AIVO-BFF-502" } },
      { status: 502 },
    );
  }

  // Pass the upstream response straight through (status + body). Forward content-type plus the
  // cache-related headers: this lets per-user reads that explicitly opt in (e.g.
  // `cache-control: private, max-age=30`) be cached by the browser, while validators
  // (`etag`/`last-modified`) enable conditional revalidation and `vary` keeps per-identity
  // responses correct. Endpoints that don't set `cache-control` upstream stay uncached, so this is
  // additive — caching is opt-in at the service, not a blanket proxy default.
  const body = await upstream.arrayBuffer();
  const resHeaders = new Headers();
  for (const h of ["content-type", "cache-control", "etag", "last-modified", "vary", "age", "expires"]) {
    const v = upstream.headers.get(h);
    if (v) resHeaders.set(h, v);
  }
  return new NextResponse(body, { status: upstream.status, headers: resHeaders });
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
