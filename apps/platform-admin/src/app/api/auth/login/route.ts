import { staffSsoRequired } from "@/lib/auth/sso-config";
import { randomUUID } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { platformLogin, type PlatformLoginFailure } from "@/lib/auth/identity";
import { writePlatformSession } from "@/lib/auth/session";
import { verifyCloudflareEmailBinding } from "@/lib/auth/cf-binding";
import { SESSION } from "@/lib/env";
import type { PlatformSession } from "@/lib/auth/claims";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";
const MFA_METHOD_COOKIE = "aivo_platform_mfa_method";

/**
 * Public error codes — the whole vocabulary the sign-in form maps to
 * localized sentences. Identifiers, never prose, and never an upstream body.
 *   FIELDS_REQUIRED      400  email/password missing or not strings
 *   INVALID_CREDENTIALS  401  unknown account OR wrong password (indistinguishable)
 *   ROLE_NOT_AUTHORIZED  403  valid credentials, not a platform role
 *   RATE_LIMITED         429  identity-svc throttled the attempt (Retry-After forwarded)
 *   MFA_DELIVERY_FAILED  503  password accepted, the verification code could not be sent
 *   UNAVAILABLE          503  identity-svc unconfigured/unreachable/timeout/5xx/malformed,
 *                             or the session cookie could not be written
 */
export type LoginErrorCode =
  | "FIELDS_REQUIRED"
  | "INVALID_CREDENTIALS"
  | "ROLE_NOT_AUTHORIZED"
  | "CF_ACCESS_EMAIL_MISMATCH"
  | "RATE_LIMITED"
  | "MFA_DELIVERY_FAILED"
  | "UNAVAILABLE";

type Stage = "parse_body" | "identity" | "mfa_cookie" | "session_write" | "unhandled";

const PUBLIC_CODE: Record<PlatformLoginFailure, LoginErrorCode> = {
  IDENTITY_UNCONFIGURED: "UNAVAILABLE",
  IDENTITY_UNREACHABLE: "UNAVAILABLE",
  IDENTITY_TIMEOUT: "UNAVAILABLE",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  ROLE_NOT_AUTHORIZED: "ROLE_NOT_AUTHORIZED",
  RATE_LIMITED: "RATE_LIMITED",
  MFA_DELIVERY_FAILED: "MFA_DELIVERY_FAILED",
  UPSTREAM_ERROR: "UNAVAILABLE",
  UNEXPECTED_STATUS: "UNAVAILABLE",
  MALFORMED_LOGIN: "UNAVAILABLE",
};

/** Adopt a shape-valid edge id so one id threads browser → BFF → identity-svc logs. */
function requestIdFrom(req: NextRequest): string {
  const h = req.headers.get("x-request-id");
  return h && /^[A-Za-z0-9._-]{8,64}$/.test(h) ? h : randomUUID();
}

/**
 * One structured line per attempt. Fields are closed-set operator data only:
 * never the email, password, MFA code, token, or request/upstream body.
 */
function logAttempt(fields: {
  requestId: string;
  stage: Stage;
  outcome: string;
  status: number;
  upstreamStatus?: number;
  upstreamCode?: string;
  cause?: string;
  cfRay?: string | null;
  durationMs: number;
}): void {
  const line = JSON.stringify({ event: "platform_login", ...fields });
  if (fields.status >= 500) console.error(line);
  else console.info(line);
}

function errorName(e: unknown): string {
  return e instanceof Error ? e.name : typeof e;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const requestId = requestIdFrom(req);
  const started = Date.now();
  const cfRay = req.headers.get("cf-ray");

  const respond = (body: Record<string, unknown>, status: number, headers: Record<string, string> = {}) => {
    const res = NextResponse.json({ ...body, requestId }, { status });
    res.headers.set("cache-control", "no-store");
    res.headers.set("x-request-id", requestId);
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  };
  const log = (f: Omit<Parameters<typeof logAttempt>[0], "requestId" | "cfRay" | "durationMs">) =>
    logAttempt({ ...f, requestId, cfRay, durationMs: Date.now() - started });

  if (staffSsoRequired()) return respond({ error: "STAFF_SSO_REQUIRED" }, 403);

  let stage: Stage = "parse_body";
  try {
    let email: unknown;
    let password: unknown;
    try {
      const body = (await req.json()) as { email?: unknown; password?: unknown } | null;
      email = body?.email;
      password = body?.password;
    } catch {
      /* non-JSON body → treated as missing fields */
    }
    if (typeof email !== "string" || !email || typeof password !== "string" || !password) {
      log({ stage, outcome: "FIELDS_REQUIRED", status: 400 });
      return respond({ error: "FIELDS_REQUIRED" }, 400);
    }

    // D18 OPS-13: when Cloudflare Access verified an email at the edge, it
    // must match the staff account signing in; refuse on mismatch and audit both.
    const cfBinding = await verifyCloudflareEmailBinding(req, email, { requestId });
    if (!cfBinding.ok) {
      log({ stage: "identity", outcome: "CF_ACCESS_EMAIL_MISMATCH", status: 403 });
      return respond({ error: "CF_ACCESS_EMAIL_MISMATCH" }, 403);
    }

    stage = "identity";
    const result = await platformLogin({ email, password }, { requestId });

    if (!result.ok) {
      const code = PUBLIC_CODE[result.error] ?? "UNAVAILABLE";
      const status = code === "UNAVAILABLE" || code === "MFA_DELIVERY_FAILED" ? 503 : result.status;
      log({
        stage,
        outcome: code,
        status,
        cause: result.error,
        ...(result.upstreamStatus !== undefined ? { upstreamStatus: result.upstreamStatus } : {}),
        ...(result.upstreamCode ? { upstreamCode: result.upstreamCode } : {}),
      });
      return respond({ error: code }, status, result.retryAfter ? { "retry-after": result.retryAfter } : {});
    }

    if (result.mfaPending) {
      stage = "mfa_cookie";
      const store = await cookies();
      const cookieOpts = {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        maxAge: 300,
      } as const;
      store.set(MFA_CHALLENGE_COOKIE, result.challengeToken, cookieOpts);
      // Which factor identity-svc issued the challenge for — the /login/mfa
      // page renders the matching flow (passkey ceremony vs OTP entry) from
      // this server-set value, never from client input (red-team round 4).
      store.set(MFA_METHOD_COOKIE, result.method, cookieOpts);
      log({ stage, outcome: "MFA_PENDING", status: 200, upstreamStatus: 200 });
      return respond({ next: "/login/mfa" }, 200);
    }

    // MFA already satisfied at the IdP — write the isolated, audience-pinned session.
    stage = "session_write";
    const session: PlatformSession = {
      userId: result.userId,
      role: result.role,
      tenantId: result.tenantId ?? null,
      accessToken: result.accessToken,
      permissions: result.permissions,
      name: result.name,
      email,
      ...(cfBinding.cfAccessEmail ? { cfAccessEmail: cfBinding.cfAccessEmail } : {}),
      audience: SESSION.audience,
      issuer: SESSION.issuer,
      mfa: true,
      assuranceLevel: "aal2",
      issuedAt: Math.floor(Date.now() / 1000),
    };
    await writePlatformSession(session);
    log({ stage, outcome: "SESSION_ISSUED", status: 200, upstreamStatus: 200 });
    return respond({ next: "/platform" }, 200);
  } catch (e) {
    // Backstop: an exception anywhere above must still yield the JSON
    // envelope, not Next's HTML 500 (which the edge rewrites to plain text).
    log({ stage, outcome: "UNAVAILABLE", status: 503, cause: errorName(e) });
    return respond({ error: "UNAVAILABLE" }, 503);
  }
}
