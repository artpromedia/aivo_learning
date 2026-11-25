import { isWorkforceSession, workforceLegacyOwner } from "@/lib/auth/workforce-session";
import { NextResponse, type NextRequest } from "next/server";
import { platformDenialEvent } from "@aivo/security/platform";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims, type PlatformSession } from "@/lib/auth/claims";
import { isJwtExpired, mintHumanDelegation, mintPlatformServiceToken } from "@/lib/auth/mint";
import { SESSION } from "@/lib/env";
import {
  isAllowedService,
  serviceBaseUrl,
  buildUpstreamUrl,
} from "@/lib/platform-api/service-registry";
import { bffRouteDecision, normalizedPathForLog } from "@/lib/platform-api/bff-allowlist";
import {
  modelServingAuthorization,
  modelServingScopeFor,
} from "@/lib/platform-api/model-serving-identity";
import {
  canonicalJson,
  decideModelProgramOperation,
  resolveModelServingOperation,
  sha256Digest,
  EMPTY_BODY_DIGEST,
  HUMAN_DELEGATION_HEADER,
} from "@/lib/platform-api/model-program-operations";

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
 *   - model-serving (C02): only an ALLOWLIST of governance paths/methods is
 *     proxied (lib/platform-api/model-program-operations.ts); each mutation
 *     needs its named `model_program.*` capability decided over the session
 *     with the canonical `@aivo/security` policy, a fresh step-up grant where
 *     the operation is a human decision, and carries a per-request signed
 *     HUMAN DELEGATION assertion (`x-aivo-human-delegation`) bound to the
 *     subject, operation, method, path, body digest and jti — the gateway
 *     verifies it and records the human, never a body-supplied actor.
 */

const HOP_BY_HOP = new Set(["host", "connection", "content-length", "transfer-encoding"]);
const MODEL_PROGRAM_STEP_UP_SCOPE = "config:update";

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

let warnedDelegationUnavailable = false;
function warnDelegationUnavailable(): void {
  if (warnedDelegationUnavailable) return;
  warnedDelegationUnavailable = true;
  console.error(
    "[platform-admin bff] cannot mint the model-serving human delegation (JWT_PRIVATE_KEY " +
      "missing or not an RSA key) — every model-program mutation is refused with 503 " +
      "DELEGATION_UNAVAILABLE until the deployment delivers the key. Reads are unaffected.",
  );
}

interface ModelServingPlan {
  /** The exact body forwarded upstream (canonical JSON, UTF-8) — hashed into the delegation. */
  body: string | undefined;
  headers: Record<string, string>;
}

/**
 * The C02 gate for `svc === "model-serving"`. Returns the plan (body bytes +
 * headers to add) or the refusal response. Never forwards anything outside
 * the allowlist, never mints a delegation for a capability the session does
 * not hold, never proxies a step-up operation without a presented grant.
 */
async function planModelServing(
  req: NextRequest,
  session: PlatformSession,
  segments: string[],
  upstreamUrl: string,
): Promise<ModelServingPlan | NextResponse> {
  const isRead = req.method === "GET" || req.method === "HEAD";
  let raw: Uint8Array | null = null;
  let parsed: unknown;
  if (!isRead) {
    raw = new Uint8Array(await req.arrayBuffer());
    if (raw.length > 0) {
      try {
        parsed = JSON.parse(Buffer.from(raw).toString("utf8"));
      } catch {
        return NextResponse.json({ error: "INVALID_JSON", code: "INVALID_JSON" }, { status: 400 });
      }
    }
  }
  const resolved = resolveModelServingOperation(req.method, segments, parsed);
  if (resolved.kind === "denied") {
    return NextResponse.json(
      { error: "OPERATION_NOT_ALLOWED", code: "OPERATION_NOT_ALLOWED", ...(resolved.detail ? { detail: resolved.detail } : {}) },
      { status: 404 },
    );
  }
  const claims = {
    sub: session.userId,
    role: session.role,
    permissions: session.permissions ?? null,
    // An impersonation session administers a CUSTOMER; it never governs the
    // model program, whatever role the acting admin holds.
    imp: Boolean(session.impersonator),
    tenantId: session.tenantId ?? null,
  };
  const capability = resolved.kind === "read" ? resolved.capability : resolved.operation.capability;
  const decision = decideModelProgramOperation(claims, capability);
  if (!decision.allowed) {
    console.warn(
      JSON.stringify(
        platformDenialEvent(decision, claims, {
          service: "model-serving",
          method: req.method,
          path: `/${segments.join("/")}`,
        }),
      ),
    );
    return NextResponse.json(
      { error: "FORBIDDEN", code: "capability_denied", capability, reason: decision.reason },
      { status: 403 },
    );
  }
  if (resolved.kind === "read") {
    return { body: undefined, headers: {} };
  }
  const operation = resolved.operation;
  // Step-up: ONLY a client-presented grant is forwarded, verbatim, and only
  // for the operations that need one (the gateway verifies it through
  // identity-svc and the delegation binds its digest). Without one the
  // console gets the fleet's `step_up_required` marker and opens the dialog.
  const stepUp = operation.stepUp ? req.headers.get("x-step-up-token")?.trim() || null : null;
  if (operation.stepUp && !stepUp) {
    return NextResponse.json(
      {
        error: "step_up_required",
        code: "step_up_required",
        scope: MODEL_PROGRAM_STEP_UP_SCOPE,
        operation: operation.operationId,
      },
      { status: 401 },
    );
  }
  // The body forwarded upstream IS the canonical JSON the delegation hashes
  // (sorted keys, compact); an absent body hashes as the empty string.
  const canonical = parsed === undefined ? "" : canonicalJson(parsed);
  const bodyDigest = canonical ? sha256Digest(canonical) : EMPTY_BODY_DIGEST;
  const delegation = await mintHumanDelegation({
    session,
    operationId: operation.operationId,
    method: req.method,
    path: new URL(upstreamUrl).pathname,
    bodyDigest,
    stepUpToken: stepUp,
  });
  if (!delegation) {
    warnDelegationUnavailable();
    return NextResponse.json(
      { error: "DELEGATION_UNAVAILABLE", code: "DELEGATION_UNAVAILABLE" },
      { status: 503 },
    );
  }
  // Bodiless writes (cancel/retry) carry no content-type: Fastify rejects
  // an empty application/json body with FST_ERR_CTP_EMPTY_JSON_BODY.
  const headers: Record<string, string> = { [HUMAN_DELEGATION_HEADER]: delegation };
  if (canonical) headers["content-type"] = "application/json";
  if (stepUp) headers["x-step-up-token"] = stepUp;
  return { body: canonical || undefined, headers };
}

async function proxy(req: NextRequest, ctx: { params: Promise<{ svc: string; path: string[] }> }) {
  const { svc, path } = await ctx.params;

  // 1. Authn/z from the validated platform session (not from any request header).
  const reviewedOwner = workforceLegacyOwner(svc, req.method, path ?? []);
  const session = reviewedOwner ? await readPlatformSession("reviewed-owner") : await readPlatformSession();
  const verdict = validatePlatformClaims(session, {
    audience: SESSION.audience,
    issuer: SESSION.issuer,
  });
  if (!verdict.ok || !session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const workforce = isWorkforceSession(session);
  if (workforce && !reviewedOwner) return NextResponse.json({ error: "workforce_owner_required" }, { status: 403 });

  // 2. Service must be in the platform registry and configured.
  if (!isAllowedService(svc)) {
    return NextResponse.json({ error: "SERVICE_NOT_ALLOWED" }, { status: 404 });
  }
  const base = serviceBaseUrl(svc);
  if (!base) {
    return NextResponse.json({ error: "SERVICE_UNCONFIGURED" }, { status: 503 });
  }
  // B01: only allowlisted (svc, method, path) tuples are forwarded (lib/platform-api/bff-allowlist.ts).
  const decision = bffRouteDecision(svc, req.method, path ?? []);
  if (!decision.allowed) {
    console.warn(
      JSON.stringify({
        level: "warn",
        msg: "bff_route_denied",
        svc,
        method: req.method,
        path: normalizedPathForLog(path ?? []),
        reason: decision.reason,
      }),
    );
    return NextResponse.json({ error: "NOT_FOUND", code: "NOT_FOUND" }, { status: 404 });
  }

  const url = buildUpstreamUrl(base, path ?? [], req.nextUrl.search);

  // 3. Build upstream request with server-authoritative identity.
  const headers = new Headers();
  for (const [k, v] of req.headers) {
    if (!HOP_BY_HOP.has(k.toLowerCase())) headers.set(k, v);
  }
  // A browser can never supply the delegation header; it is minted below or absent.
  headers.delete(HUMAN_DELEGATION_HEADER);
  headers.set("x-aivo-user", session.userId);
  if (!workforce) headers.set("x-aivo-active-role", session.role);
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
    if (workforce) return NextResponse.json({ error: "session_expired", code: "SESSION_EXPIRED" }, { status: 401 });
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

  let body: BodyInit | undefined;
  if (svc === "model-serving") {
    // C02: allowlist → capability → step-up → human delegation. The plan's
    // body is the canonical JSON the delegation hashes; nothing else is sent.
    const plan = await planModelServing(req, session, path ?? [], url);
    if (plan instanceof NextResponse) return plan;
    // A step-up token is forwarded ONLY when the plan says the operation
    // needs it (and then it is bound into the delegation).
    headers.delete("x-step-up-token");
    for (const [k, v] of Object.entries(plan.headers)) headers.set(k, v);
    body = plan.body;
    // CC-05: model-serving-svc authenticates WORKLOAD identity. Reads present
    // the projected `model-serving:read` token; governance mutations the
    // `model-serving:program.govern` token — each re-read from its projected
    // file per request (kubelet rotation) and never logged. The human actor
    // now travels as the signed delegation (plus x-aivo-user / x-aivo-active-
    // role for diagnostics). Without the mount the session bearer goes
    // instead — the gateway ignores it on open reads in `static` mode and
    // rejects it (401 audience-foreign) in `dual` / `identity`; governance
    // mutations need the mount in every mode, so a misconfigured pod fails
    // visibly rather than silently.
    const workload = modelServingAuthorization(modelServingScopeFor(req.method));
    if (workload) headers.set("authorization", workload);
  } else {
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
    body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
  }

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
