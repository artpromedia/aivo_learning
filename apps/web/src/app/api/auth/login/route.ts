/**
 * Real login (M4) — POST { email, password } → identity-svc, then store the access token + tenant
 * UUID in the session so the BFF can forward a verifiable token to every service. Env-gated on
 * IDENTITY_SVC_URL: unset → 503, and the app keeps using the mock role-picker sign-in.
 */
import { NextResponse } from "next/server";
import { loginWithIdentity } from "@/lib/auth/identity";
import { writeSession } from "@/lib/auth/session";
import { writeRoleNotSetUpNotice } from "@/lib/auth/role-not-setup-notice";
import {
  peekSharedRateLimit,
  checkRateLimit,
  clearSharedRateLimit,
} from "@/server/core/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// BFF-layer brute-force guard (F-28). Defense-in-depth in front of identity-svc:
// cap login attempts per IP+email window so credential-stuffing is throttled at
// the edge of this app, not only at the identity service. The window resets on a
// successful login so a legitimate user isn't penalised by earlier fat-fingers.
const LOGIN_MAX_ATTEMPTS = Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 10);
const LOGIN_WINDOW_MS = Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS ?? 5 * 60_000);

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: Request) {
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    return NextResponse.json(
      { status: "error", error: { code: "IDENTITY_UNCONFIGURED", message: "IDENTITY_SVC_URL not set", ref: "AIVO-AUTH-503" } },
      { status: 503 },
    );
  }
  const { email, password } = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  if (!email || !password) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_REQUEST", message: "email and password required", ref: "AIVO-AUTH-400" } },
      { status: 400 },
    );
  }

  // Rate-limit BEFORE hitting identity-svc, keyed by IP + email so neither a
  // single IP nor a single account can be hammered. `peek` gates without
  // consuming budget; a real attempt below consumes one on failure. The window
  // is shared across replicas (Redis) and fails closed in production.
  const rlKey = `login:${clientIp(req)}:${email.toLowerCase()}`;
  const gate = await peekSharedRateLimit(rlKey, LOGIN_MAX_ATTEMPTS);
  if (gate.remaining <= 0) {
    const retryAfter = Math.max(1, Math.ceil((gate.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { status: "error", error: { code: "RATE_LIMITED", message: "Too many login attempts — try again later", ref: "AIVO-AUTH-429" } },
      { status: 429, headers: { "retry-after": String(retryAfter) } },
    );
  }

  const result = await loginWithIdentity(baseUrl, email, password);
  if (!result.ok) {
    if (result.mfaPending) {
      // Correct password, second factor outstanding. NO session cookie is
      // written — the caller must complete /api/auth/verify-mfa (identity-svc)
      // first. Not counted as a rate-limit failure (credentials were valid),
      // but the budget isn't cleared either until a session actually exists.
      return NextResponse.json(
        {
          status: "mfa_required",
          mfa: { mfaToken: result.mfaToken, mfaMethod: result.mfaMethod },
        },
        { status: 401 },
      );
    }
    if (result.status === 429) {
      // identity-svc's own cooldown: relay it as a cooldown (typed + Retry-After),
      // not as a failed credential — it spends none of this guard's budget.
      return NextResponse.json(
        { status: "error", error: { code: "RATE_LIMITED", message: "Too many login attempts — try again later", ref: "AIVO-AUTH-429" } },
        { status: 429, ...(result.retryAfterSeconds ? { headers: { "retry-after": String(result.retryAfterSeconds) } } : {}) },
      );
    }
    if (result.status === 403 && result.code === "role_not_enabled") {
      // The page named in `next` shows its explanation only to a web session or
      // to the sealed notice. This sign-in wrote no session, so without the
      // notice the page sends the person back to sign-in with nothing said.
      // The server actions and the Clerk exchange write it the same way.
      // If the notice cannot be written, `next` is left out: the client then
      // shows the message below instead of following a link that leads back.
      let noticeWritten = false;
      try {
        await writeRoleNotSetUpNotice(result.rawRole ?? "UNKNOWN");
        noticeWritten = true;
      } catch (err) {
        // Content-free: no role, no account, no cookie value. The answer
        // below still carries the code and the message.
        console.error(
          "[auth-login] role_notice_write_failed:",
          err instanceof Error ? err.name : "unknown",
        );
      }
      return NextResponse.json(
        {
          status: "error",
          error: {
            code: "ROLE_NOT_ENABLED",
            message: "This workspace is not set up for your role yet. Contact your school or district administrator for help.",
            ref: "AIVO-AUTH",
          },
          ...(noticeWritten ? { next: "/signin/workspace-not-set-up" } : {}),
        },
        { status: 403 },
      );
    }
    await checkRateLimit(rlKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS); // consume one failure
    return NextResponse.json(
      { status: "error", error: { code: "LOGIN_FAILED", message: result.error, ref: "AIVO-AUTH" } },
      { status: result.status },
    );
  }
  await clearSharedRateLimit(rlKey); // successful login clears accumulated failures
  // Customer-session guard (red-team close-out): identity-svc's public login
  // already bounces staff, and this mirrors it — a platform-plane identity
  // never gets an aivo_session from this route either. Raw-role keyed: the
  // web mapping would disguise scoped staff roles as "parent".
  {
    const { isPlatformRole } = await import("@aivo/security");
    if (isPlatformRole(result.rawRole ?? "")) {
      return NextResponse.json(
        { status: "error", error: { code: "PLATFORM_SURFACE_REQUIRED", message: "Staff accounts sign in on the AIVO control plane.", ref: "AIVO-AUTH" } },
        { status: 403 },
      );
    }
  }
  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    email,
    // Carry the user's name so the UI greets them by name, never by email.
    ...(result.name ? { name: result.name } : {}),
    ...(result.permissions != null ? { permissions: result.permissions } : {}),
    // School-scope claims (Round 3): primary pin + durable assignment set,
    // decoded from the identity token — powers the campus scope switcher.
    ...(result.schoolId ? { schoolId: result.schoolId } : {}),
    ...(result.availableSchoolIds ? { availableSchoolIds: result.availableSchoolIds } : {}),
  });
  return NextResponse.json({ status: "success", data: { userId: result.userId, role: result.role, tenantId: result.tenantId } });
}
