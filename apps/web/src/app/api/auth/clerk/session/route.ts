import { mapIdentityRoleStrict } from "@/lib/auth/identity";
import { isUnmappedProvisionableRole } from "@/lib/auth/roles";
import { writeRoleNotSetUpNotice } from "@/lib/auth/role-not-setup-notice";
/**
 * Session bridge: Clerk session → AIVO session cookie (ADR 0022 Phase 6).
 *
 * POST — requires a LIVE Clerk session (from clerkMiddleware's request
 * context; never a token read from the request body):
 *   1. auth() proves the browser's Clerk session; getToken() mints the current
 *      Clerk session JWT server-side.
 *   2. That token is exchanged at identity-svc POST /api/auth/clerk/exchange —
 *      identity-svc is the ONLY authority for the AIVO UUID/role/tenant.
 *   3. On 200 the single aivo_session cookie is (over)written with
 *      provider:"clerk" and maxAge = expiresIn + 300s — one browser, one
 *      session, whichever flow completed last.
 *   4. The signed aivo_auth_state cookie (preserved returnTo/plan/invite
 *      context from /signin entry) is consumed + cleared here, and echoed back
 *      to the client for routing.
 *
 * On exchange failure the Clerk session is deliberately KEPT (design contract
 * §8: identity is verified, only context failed) — the error envelope is
 * returned verbatim so the UI shows the exchange-failed state and retries the
 * exchange only.
 *
 * EVERY exit is a JSON envelope, including the unexpected ones. The client
 * state machine reads `{error}` off the body; an uncaught throw here would
 * hand it Next's HTML error page instead, which parses to null and collapses
 * every distinct operator fault into one indistinguishable "we couldn't load
 * your account details" card — with nothing in the response to tell them
 * apart. So the handler catches, names the failing hop, and logs it:
 *   identity_unconfigured        IDENTITY_SVC_URL is not set on this deployment
 *   identity_unreachable         this pod could not reach identity-svc at all
 *   identity_temporarily_unavailable  identity-svc's OWN 502 — it could not
 *                                reach the Clerk Backend API (bad/foreign
 *                                secret key, or blocked egress)
 *   session_write_failed         the exchange SUCCEEDED and sealing the
 *                                aivo_session cookie threw (in production
 *                                cookie-crypto refuses a missing or
 *                                placeholder COOKIE_SECRET/AUTH_SECRET)
 *   bridge_failed                anything else this route threw
 * None of these disclose anything about an account: they name infrastructure,
 * which is exactly what a 5xx already admits.
 */
import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { isPlatformRole } from "@aivo/security";
import { isBridgeFaultReason, recordBridgeFault } from "@/lib/auth/fault-metrics";
import { authProviderMode } from "@/lib/auth/provider-mode";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { writeSession } from "@/lib/auth/session";
import { supportRefFromRequestId } from "@/lib/auth/support-ref";
import {
  exchangeClerkToken,
  sessionFromClerkExchange,
  clerkSessionMaxAgeSeconds,
} from "@/lib/auth/clerk-session";
import { nextRouteForExchange } from "@/lib/auth/clerk-exchange-client";
import {
  AUTH_STATE_COOKIE,
  decodeAuthState,
  safeSameSitePath,
  type AuthReturnState,
} from "@/lib/auth/signed-return";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Correlation id for this exchange (workstream 6): one id threads browser →
 * this bridge → identity-svc logs. An inbound x-request-id is honoured when
 * shape-valid (so an edge/proxy id survives); anything else gets a fresh
 * UUID. The SAME id is forwarded to identity-svc and echoed back to the
 * browser, and the support reference shown on fault cards is a short hash of
 * it — resolvable only in server logs, no PII by construction.
 */
function requestIdFrom(req: NextRequest): string {
  const h = req.headers.get("x-request-id");
  return h && /^[A-Za-z0-9._-]{8,64}$/.test(h) ? h : randomUUID();
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Read + clear the signed auth-state cookie; invalid/expired states are just absent. */
async function consumeAuthState(): Promise<AuthReturnState | null> {
  const store = await cookies();
  const raw = store.get(AUTH_STATE_COOKIE)?.value;
  if (raw === undefined) return null;
  store.delete(AUTH_STATE_COOKIE);
  return decodeAuthState(raw);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const requestId = requestIdFrom(req);
  const ref = supportRefFromRequestId(requestId);

  /** Every exit carries the correlation id; error envelopes carry the ref. */
  const respond = (body: Record<string, unknown>, status: number): NextResponse => {
    const res = NextResponse.json(body, { status });
    res.headers.set("x-request-id", requestId);
    return res;
  };
  const err = (error: string, status: number, extra: Record<string, unknown> = {}): NextResponse =>
    respond(status >= 403 ? { error, ref, ...extra } : { error, ...extra }, status);
  /**
   * An infrastructure fault: same JSON envelope the client already
   * understands, plus one greppable server-side line (with the request id +
   * ref) so the pod log names the failing hop. `detail` is operator text only
   * (config/dependency state) — never a token, an identifier, or anything
   * about the account.
   */
  const fault = (error: string, status: number, detail: string): NextResponse => {
    console.error(`[clerk-session] ${error}: ${detail} (requestId=${requestId} ref=${ref})`);
    // Deterministic faults also feed the per-pod counter behind
    // /api/metrics/auth (identity_exchange_deterministic_fault_total) so the
    // first occurrence pages instead of waiting for a log grep.
    // identity_unreachable stays log-only: transient network state, not a
    // deterministic operator fault.
    if (isBridgeFaultReason(error)) recordBridgeFault(error);
    return err(error, status, { deterministic: true });
  };

  try {
    return await handle(req, { requestId, respond, err, fault });
  } catch (e) {
    // Backstop so the contract above holds for real: the client only ever
    // parses JSON off this route, never an HTML error page.
    return fault("bridge_failed", 500, message(e));
  }
}

interface HandleCtx {
  requestId: string;
  respond: (body: Record<string, unknown>, status: number) => NextResponse;
  err: (error: string, status: number, extra?: Record<string, unknown>) => NextResponse;
  fault: (error: string, status: number, detail: string) => NextResponse;
}

async function handle(req: NextRequest, ctx: HandleCtx): Promise<NextResponse> {
  const { requestId, respond, err, fault } = ctx;
  if (authProviderMode() === "legacy") {
    // Rollback posture: the bridge simply doesn't exist under legacy.
    return err("auth_provider_unavailable", 503);
  }
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return fault("identity_unconfigured", 502, "IDENTITY_SVC_URL is not set");

  let clerkUserId: string | null = null;
  let clerkSessionId: string | null = null;
  let getToken: (() => Promise<string | null>) | null = null;
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const state = await auth();
    clerkUserId = state.userId;
    clerkSessionId = (state as { sessionId?: string | null }).sessionId ?? null;
    getToken = state.getToken;
  } catch {
    return err("unauthorized", 401);
  }
  // Exact binding (red-team round 3): subject AND sessionId are both
  // REQUIRED to mint — a runtime that cannot name the live Clerk session
  // cannot produce a cookie anchored to it. Fail closed, never bind partially.
  if (!clerkUserId || !clerkSessionId || !getToken) return err("unauthorized", 401);

  const clerkToken = await getToken().catch(() => null);
  if (!clerkToken) return err("unauthorized", 401);

  const state = await consumeAuthState();

  // Optional body: {plan} — the ONLY client-supplied field, forwarded for
  // identity-svc to validate against its own catalog. Roles/tenants are never
  // read from the body.
  let bodyPlan: string | undefined;
  let familySignup = false;
  try {
    const body = (await req.json()) as { plan?: unknown; intent?: unknown } | null;
    familySignup = body?.intent === "family_signup";
    if (body && typeof body.plan === "string") bodyPlan = body.plan;
  } catch {
    /* empty body is fine */
  }
  const plan = bodyPlan ?? state?.plan;

  const result = await exchangeClerkToken(baseUrl, clerkToken, {
    ...(plan ? { plan } : {}),
    ...(accessEntryEnabled() ? { intent: (familySignup || state?.intent === "signup") ? "family_signup" as const : "sign_in" as const } : {}),
    requestId,
  });
  if (!result.ok) {
    if (result.status === 0) return fault("identity_unreachable", 502, "exchange call failed");
    if (result.status >= 500) {
      // identity-svc answered, and said something is wrong on ITS side. Name
      // it in the log; the body stays exactly what identity-svc sent.
      console.error(
        `[clerk-session] identity-svc ${result.status} ${result.error}` +
          `${result.code ? ` code=${result.code}` : ""} (requestId=${requestId})`,
      );
    }
    // Verbatim envelope — the client state machine maps these to contract
    // states. identity-svc's operator `code`/`deterministic` ride along so
    // the client can refuse to auto-retry a fault that cannot heal (missing
    // schema, revoked db grants), and Retry-After passes through for 429.
    const extra: Record<string, unknown> = {};
    if (result.code) extra.code = result.code;
    if (typeof result.deterministic === "boolean") extra.deterministic = result.deterministic;
    // The platform refusal's typed contract carries the supported door
    // (WS-R1). Relayed ONLY for that error and only when it is an https URL —
    // the browser card still renders its own configured URL; this keeps the
    // envelope truthful for API consumers and the certification journey.
    if (
      result.error === "platform_surface_required" &&
      typeof result.next === "string" &&
      /^https:\/\//.test(result.next)
    ) {
      extra.next = result.next;
    }
    // In the body as well as the header: the client state machine reads the
    // parsed envelope, not response headers.
    if (result.retryAfterSeconds !== undefined) extra.retryAfterSeconds = result.retryAfterSeconds;
    const res = err(result.error, result.status, extra);
    if (result.retryAfterSeconds !== undefined) {
      res.headers.set("retry-after", String(result.retryAfterSeconds));
    }
    return res;
  }

  // Belt-and-braces for the identity-svc platform gate (red-team WS-R1):
  // this customer BFF must never seal a session — nor expose an access token
  // — for a platform-plane identity, even if identity-svc regresses. Checked
  // on the RAW identity-svc role: the web ROLE_MAP would fall a scoped staff
  // role (SALES, SUPPORT, …) back to "parent", which is exactly the confused
  // deputy this refuses. `next` mirrors identity-svc's own refusal envelope.
  if (isPlatformRole(result.data.user.role)) {
    return err("platform_surface_required", 403, {
      next: process.env.NEXT_PUBLIC_PLATFORM_ADMIN_LOGIN_URL || "https://admin.aivolearning.com/login",
    });
  }

  const rawRole = result.data.user.role.toUpperCase();
  if (!mapIdentityRoleStrict(rawRole)) {
    if (isUnmappedProvisionableRole(rawRole)) {
      await writeRoleNotSetUpNotice(rawRole);
      return err("role_not_enabled", 403, { next: "/signin/workspace-not-set-up" });
    }
    if (accessEntryEnabled()) {
      return err("identity_review", 409);
    }
    await writeRoleNotSetUpNotice(rawRole);
    return err("role_not_enabled", 403, { next: "/signin/workspace-not-set-up" });
  }
  const session = {
    ...sessionFromClerkExchange(result.data),
    // Identity binding (red-team P1-2, exact since round 3): the cookie
    // names the EXACT Clerk user + session it was minted from — both
    // non-empty, guaranteed by the 401 above; getSession refuses to serve it
    // for any other live Clerk identity (account switch, rotation,
    // revocation).
    clerk: { subject: clerkUserId, sessionId: clerkSessionId },
  };
  try {
    await writeSession(session, {
      maxAgeSeconds: clerkSessionMaxAgeSeconds(result.data.expiresIn),
    });
  } catch (e) {
    // The exchange succeeded — identity is verified and the AIVO account
    // resolved — so this is OUR deployment, not the user and not Clerk. Say
    // so plainly rather than letting the throw become an HTML 500.
    return fault("session_write_failed", 500, message(e));
  }

  // Best-effort audit mirror (identity-svc audits the exchange
  // authoritatively) — a DB hiccup must never break sign-in.
  if (session.tenantId) {
    try {
      const { getDb } = await import("@/server/db/client");
      const { appendAudit } = await import("@/server/core/audit");
      await appendAudit(await getDb(), {
        tenantId: session.tenantId,
        actorId: session.userId,
        actorRole: session.role,
        action: "auth.clerk.session",
        resource: `user/${session.userId}`,
        subjectId: session.userId,
        outcome: "OK",
        details: { resolution: result.data.onboarding?.resolution ?? "linked" },
      });
    } catch {
      /* audit append must never break sign-in */
    }
  }

  const { user, availableRoles, activeContext, contexts, onboarding } = result.data;
  const payload = {
    user,
    availableRoles,
    activeContext,
    contexts,
    onboarding,
    // Preserved pre-auth context, already signature-verified; returnTo is only
    // ever honoured after same-site validation.
    state: {
      returnTo: safeSameSitePath(state?.returnTo) ?? null,
      plan: plan ?? null,
      invite: state?.invite ?? null,
    },
  };
  // Server-authorized destination (workstream 7): computed HERE from
  // identity-svc's own data + the signature-verified state — never from a raw
  // client URL. The client treats it as the routing verdict; a same-site
  // validation on its side is defense-in-depth, not the authority.
  let next = nextRouteForExchange(payload);
  if (accessEntryEnabled()) {
    if (onboarding.requiredActions?.includes("set_migrated_password")) next = "/account/security?setup=password";
    else if (next === "/context" && payload.state.returnTo) next = "/context?continue=" + encodeURIComponent(payload.state.returnTo);
  }
  return respond({ ...payload, next }, 200);
}
