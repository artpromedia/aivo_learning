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
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { authProviderMode } from "@/lib/auth/provider-mode";
import { writeSession } from "@/lib/auth/session";
import {
  exchangeClerkToken,
  sessionFromClerkExchange,
  clerkSessionMaxAgeSeconds,
} from "@/lib/auth/clerk-session";
import {
  AUTH_STATE_COOKIE,
  decodeAuthState,
  safeSameSitePath,
  type AuthReturnState,
} from "@/lib/auth/signed-return";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function err(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * An infrastructure fault: same JSON envelope the client already understands,
 * plus one greppable server-side line so the pod log names the failing hop.
 * `detail` is operator text only (config/dependency state) — never a token,
 * an identifier, or anything about the account.
 */
function fault(error: string, status: number, detail: string): NextResponse {
  console.error(`[clerk-session] ${error}: ${detail}`);
  return err(error, status);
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
  try {
    return await handle(req);
  } catch (e) {
    // Backstop so the contract above holds for real: the client only ever
    // parses JSON off this route, never an HTML error page.
    return fault("bridge_failed", 500, message(e));
  }
}

async function handle(req: NextRequest): Promise<NextResponse> {
  if (authProviderMode() === "legacy") {
    // Rollback posture: the bridge simply doesn't exist under legacy.
    return err("auth_provider_unavailable", 503);
  }
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return fault("identity_unconfigured", 502, "IDENTITY_SVC_URL is not set");

  let clerkUserId: string | null = null;
  let getToken: (() => Promise<string | null>) | null = null;
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const state = await auth();
    clerkUserId = state.userId;
    getToken = state.getToken;
  } catch {
    return err("unauthorized", 401);
  }
  if (!clerkUserId || !getToken) return err("unauthorized", 401);

  const clerkToken = await getToken().catch(() => null);
  if (!clerkToken) return err("unauthorized", 401);

  const state = await consumeAuthState();

  // Optional body: {plan} — the ONLY client-supplied field, forwarded for
  // identity-svc to validate against its own catalog. Roles/tenants are never
  // read from the body.
  let bodyPlan: string | undefined;
  try {
    const body = (await req.json()) as { plan?: unknown } | null;
    if (body && typeof body.plan === "string") bodyPlan = body.plan;
  } catch {
    /* empty body is fine */
  }
  const plan = bodyPlan ?? state?.plan;

  const result = await exchangeClerkToken(baseUrl, clerkToken, plan ? { plan } : {});
  if (!result.ok) {
    if (result.status === 0) return fault("identity_unreachable", 502, "exchange call failed");
    if (result.status >= 500) {
      // identity-svc answered, and said something is wrong on ITS side. Name
      // it in the log; the body stays exactly what identity-svc sent.
      console.error(`[clerk-session] identity-svc ${result.status} ${result.error}`);
    }
    // Verbatim envelope — the client state machine maps these to contract states.
    return err(result.error, result.status);
  }

  const session = sessionFromClerkExchange(result.data);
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
  return NextResponse.json({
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
  });
}
