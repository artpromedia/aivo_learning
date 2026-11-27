/**
 * Canonical IEP plane BFF proxy — apps/web ↔ services/iep-svc.
 *
 * `/api/iep-canonical/<rest>` → `<IEP_SVC_URL>/api/iep/<rest>`. This is
 * deliberately a SEPARATE, dedicated proxy from the generic
 * `/api/bff/[svc]/[...path]/route.ts` — that catch-all forwards session
 * identity but never checks a feature flag or gates on `authorize()`, and
 * the canonical IEP plane must fail closed on BOTH: a tenant that has not
 * cut over to `iep_canonical_cutover` gets an honest "not enabled" response
 * on every route here, never a silent 200 with iep-svc data an unmigrated
 * tenant has no business seeing.
 *
 * Auth: `authorizeIepCanonicalRead()` gates on this app's coarse
 * `iep:read`/`iep:write` permission (same convention as every
 * `app/api/iep/*` legacy route — `iep:write` for mutating verbs, matching
 * e.g. signature/route.ts and proposal/[proposalId]/agree/route.ts, both of
 * which parents reach today via session-supplied grant-aware permissions,
 * not the static role default), PLUS one route-scoped exception: a bare
 * `learner` role is admitted for GET only, so an eligible student can reach
 * their own self-service reads (`StudentTransition.tsx`) — see that
 * function's doc comment (`server/core/http.ts`) for why this is scoped to
 * this proxy alone rather than a global `ROLE_PERMS.learner` grant. iep-svc
 * then RE-enforces fine-grained relationship authority itself
 * (`requireStaffOnLearner` / `requireGuardianOnLearner`) — this BFF never
 * widens what a caller may do, it only forwards who they are.
 *
 * Identity forwarding mirrors the generic BFF proxy exactly: the session's
 * real identity-svc access token when present, else a freshly minted
 * stand-in (`mintServiceToken`) — the SAME RS256/`aivo:identity-svc` scheme
 * iep-svc's `authenticate` preHandler (`@aivo/security` `verifyJWT`)
 * accepts. A cookieless native client's verified Bearer is honored the same
 * way. No token → no forward (fail closed, never an anonymous upstream
 * call).
 *
 * 410-aware: whatever status iep-svc returns — including a future typed 410
 * naming a retired canonical route — is relayed to the client VERBATIM
 * (never swallowed into a generic 500). `src/lib/api/iepCanonical.ts` reads
 * that status and renders the honest retirement message.
 */
import { NextResponse } from "next/server";
import { authorizeIepCanonicalRead, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken, verifyServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { isIepCanonicalEnabledForTenant } from "@/server/services/iep/cutover";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOP_BY_HOP = new Set(["host", "connection", "content-length", "transfer-encoding"]);
const STRIPPED_INBOUND = new Set(["authorization", "cookie"]); // never forward the caller's raw cookie/bearer — we mint our own
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function jsonError(status: number, code: string, message: string, ref: string) {
  return NextResponse.json({ status: "error", error: { code, message, ref } }, { status });
}

const NOT_ENABLED = () =>
  jsonError(
    403,
    "IEP_CANONICAL_NOT_ENABLED",
    "The canonical IEP plane is not enabled for this tenant yet.",
    "AIVO-IEP-CANONICAL-OFF",
  );

async function handle(req: Request, path: string[]): Promise<NextResponse> {
  return guard(async () => {
    const method = req.method.toUpperCase();
    const familyDraftAction = method === "POST" && (
      (path.length === 4 && path[0] === "learners" && path[2] === "family-drafts" && path[3] === "import") ||
      (path.length === 3 && path[0] === "family-drafts" && path[2] === "share")
    );
    const perm = WRITE_METHODS.has(method) && !familyDraftAction ? "iep:write" : "iep:read";
    // GET-only override admits a bare `learner` role for their own
    // self-service reads — see `authorizeIepCanonicalRead`'s doc comment.
    const auth = await authorizeIepCanonicalRead(perm, method);
    if (auth instanceof NextResponse) return auth;

    const enabled = await isIepCanonicalEnabledForTenant(auth.actor.tenantId);
    if (!enabled) return NOT_ENABLED();

    const base = serviceBaseUrl("iepCanonical");
    if (!base) {
      return jsonError(503, "SERVICE_UNCONFIGURED", 'No URL configured for "iepCanonical"', "AIVO-BFF-503");
    }

    const search = new URL(req.url).search;
    const target = buildUpstreamUrl(base, ["api", "iep", ...path], search);

    const outboundHeaders = new Headers();
    req.headers.forEach((v, k) => {
      if (!HOP_BY_HOP.has(k.toLowerCase()) && !STRIPPED_INBOUND.has(k.toLowerCase())) outboundHeaders.set(k, v);
    });

    // Identity: real session cookie first; a verified Bearer for cookieless
    // native clients otherwise. Mirrors app/api/bff/[svc]/[...path]/route.ts.
    let session = await getSession();
    if (!session) {
      const presented = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
      if (presented) {
        const claims = await verifyServiceToken(presented);
        if (claims) {
          session = { userId: claims.userId, role: claims.role, tenantId: claims.tenantId, accessToken: presented };
        }
      }
    }
    let token = session?.accessToken;
    if (session && !token) token = (await mintServiceToken(session)) ?? undefined;
    if (!session || !token) {
      // authorize() already proved a verified actor exists — reaching here
      // means service-token signing itself is unconfigured (no
      // JWT_PRIVATE_KEY), not that the caller is unauthenticated.
      return jsonError(503, "SERVICE_AUTH_UNAVAILABLE", "Could not mint a service token for iep-svc.", "AIVO-BFF-503");
    }
    outboundHeaders.set("authorization", `Bearer ${token}`);
    outboundHeaders.set("x-aivo-user", auth.actor.id);
    outboundHeaders.set("x-aivo-active-role", auth.actor.role);

    const init: RequestInit = { method, headers: outboundHeaders, redirect: "manual" };
    if (method !== "GET" && method !== "HEAD") init.body = await req.arrayBuffer();

    let upstream: Response;
    try {
      upstream = await fetch(target, init);
    } catch {
      return jsonError(502, "SERVICE_UNREACHABLE", 'Could not reach "iep-svc"', "AIVO-BFF-502");
    }

    const bodyBuf = await upstream.arrayBuffer();
    const resHeaders = new Headers();
    for (const h of [
      "content-type",
      "content-disposition",
      "x-content-type-options",
      "x-export-receipt-id",
      "x-iep-content-hash",
      "etag",
      "last-modified",
      "vary",
    ]) {
      const v = upstream.headers.get(h);
      if (v) resHeaders.set(h, v);
    }
    // Never let browsers or intermediaries cache sensitive IEP records or 403 revocations.
    resHeaders.set("cache-control", "no-store");

    // BFF-side defense-in-depth audit trail for every mutating canonical
    // call. This is ADDITIVE to iep-svc's own hash-chained
    // `emitIepAudit` (the authoritative record of what iep-svc did); a
    // local outage here must never block or roll back the already-issued
    // upstream write.
    if (WRITE_METHODS.has(method)) {
      try {
        const db = await getDb();
        await appendAudit(db, {
          tenantId: auth.actor.tenantId,
          actorId: auth.actor.id,
          actorRole: auth.actor.role,
          action: `iep_canonical.proxy.${method.toLowerCase()}`,
          resource: `/api/iep/${path.join("/")}`,
          outcome: upstream.ok ? "OK" : "Blocked",
          details: { status: upstream.status },
        });
      } catch {
        /* best-effort — see comment above */
      }
    }

    return new NextResponse(bodyBuf, { status: upstream.status, headers: resHeaders });
  });
}

type Ctx = { params: Promise<{ path?: string[] }> };
async function route(req: Request, { params }: Ctx) {
  const { path } = await params;
  return handle(req, path ?? []);
}

export const GET = route;
export const POST = route;
export const PUT = route;
export const PATCH = route;
export const DELETE = route;
