import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { SESSION } from "@/lib/env";
import {
  isAllowedService,
  serviceBaseUrl,
  buildUpstreamUrl,
} from "@/lib/platform-api/service-registry";
import {
  modelServingAuthorization,
  modelServingScopeFor,
} from "@/lib/platform-api/model-serving-identity";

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

// One loud line per process, not one per request: a missing signing key is a
// deployment defect (web-platform-admin-secrets must deliver JWT_PRIVATE_KEY),
// and the operator-visible symptom — every mutation failing ~15 minutes into a
// session — is otherwise untraceable to it.
let warnedMintUnavailable = false;
function warnMintUnavailable(): void {
  if (warnedMintUnavailable) return;
  warnedMintUnavailable = true;
  console.error(
    "[platform-admin bff] access token expired and no JWT_PRIVATE_KEY is configured — " +
      "cannot re-mint, refusing the call with 401 session_expired. Operators will be " +
      "forced to re-login every 15 minutes until the deployment delivers JWT_PRIVATE_KEY " +
      "(see infra/k8s/web/platform-admin + external-secrets).",
  );
}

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
  //
  // When re-minting is IMPOSSIBLE (no JWT_PRIVATE_KEY in this deployment),
  // fail fast with a typed session_expired instead of forwarding a token we
  // already know the backend must reject: the downstream 401 renders in the
  // console as an opaque "failed (HTTP_401)" that took an incident to trace,
  // while session_expired tells the operator exactly what to do (re-login)
  // and the process log names the missing key for the on-call.
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (!minted) {
      warnMintUnavailable();
      return NextResponse.json(
        { error: "session_expired", code: "SESSION_EXPIRED" },
        { status: 401 },
      );
    }
    bearer = minted;
  }
  headers.set("authorization", `Bearer ${bearer}`);
  // CC-05: model-serving-svc authenticates WORKLOAD identity. Reads present
  // the projected `model-serving:read` token; governance mutations (source-
  // card decide / revoke, …) the `model-serving:program.govern` token — each
  // re-read from its projected file per request (kubelet rotation) and never
  // logged. The human actor still travels as x-aivo-user / x-aivo-active-
  // role, which the gateway records on every governance row. Without the
  // mount the session bearer goes instead — the gateway ignores it on open
  // reads in `static` mode and rejects it (401 audience-foreign) in `dual` /
  // `identity`; governance mutations need the mount in every mode, so a
  // misconfigured pod fails visibly rather than silently.
  if (svc === "model-serving") {
    const workload = modelServingAuthorization(modelServingScopeFor(req.method));
    if (workload) headers.set("authorization", workload);
  }
  // Step-up token (high-risk ops, round 10). ONLY a client-presented token
  // is forwarded, VERBATIM — it is the exact identity-issued grant the
  // step-up exchange returned, and the mutation that needs it presents it
  // explicitly. There is deliberately NO session-grant fallback: a grant
  // parked on the session was forwarded to whichever request arrived next
  // (a polling GET, a concurrent background refresh) and, being single-use
  // (jti-consumed downstream), was burned before the intended mutation ran.
  // There is likewise NO local minting fallback — this BFF has no authority
  // to manufacture step-up grants, and stepUpUntil is UI state, never a
  // mint source.
  const stepUp = req.headers.get("x-step-up-token");
  if (stepUp) {
    headers.set("x-step-up-token", stepUp);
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
