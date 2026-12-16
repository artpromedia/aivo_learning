/**
 * Native (mobile) login — M4 auth, cookieless variant of /api/auth/login.
 *
 * Runs the same identity-svc email/password exchange, but RETURNS the access token + tenant in the
 * JSON body for secure on-device storage (expo-secure-store) instead of setting an httpOnly cookie
 * (React Native has no usable cookie jar). The mobile app then sends `Authorization: Bearer <token>`
 * on every request; the BFF verifies it for cookieless clients (see api/bff/[svc]/[...path]/route).
 *
 * Env-gated on IDENTITY_SVC_URL: unset → 503, same as the web login route.
 */
import { NextResponse } from "next/server";
import { loginWithIdentity } from "@/lib/auth/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  // Native callers flag themselves with `x-aivo-client: native` so identity-svc
  // returns the refresh token in the JSON body (the device has no cookie jar to
  // receive the httpOnly cookie the web uses). We forward the header verbatim
  // and pass the resulting refreshToken through below. Browsers never send the
  // header, so cookie behavior for everyone else is untouched.
  const isNative = req.headers.get("x-aivo-client")?.trim().toLowerCase() === "native";
  const result = await loginWithIdentity(
    baseUrl,
    email,
    password,
    fetch,
    "public",
    isNative ? { "x-aivo-client": "native" } : {},
  );
  if (!result.ok) {
    if (result.mfaPending) {
      // Correct password, second factor outstanding. No access token is
      // returned (fail closed) — the mobile client must complete the challenge
      // via identity-svc POST /api/auth/verify-mfa (through the BFF proxy)
      // using this challenge token, which yields the real access token.
      return NextResponse.json(
        {
          status: "mfa_required",
          mfa: { mfaToken: result.mfaToken, mfaMethod: result.mfaMethod },
        },
        { status: 401 },
      );
    }
    if (result.status === 403 && result.error === "platform_surface_required") {
      // Typed wrong-surface contract (red-team round 3): identity-svc verified
      // the credential and named the control plane. Relay the door for the
      // native client to DISPLAY — the mobile app is a customer surface and
      // must never mint anything for a platform identity.
      return NextResponse.json(
        {
          status: "error",
          error: {
            code: "PLATFORM_SURFACE_REQUIRED",
            message: "This account signs in on the AIVO admin console, not in this app.",
            ref: "AIVO-AUTH",
          },
          ...(result.next ? { next: result.next } : {}),
        },
        { status: 403 },
      );
    }
    if (result.status === 429) {
      // identity-svc's cooldown, relayed with its Retry-After so a native
      // client (and the staging fixture controller) waits the exact window.
      return NextResponse.json(
        { status: "error", error: { code: "RATE_LIMITED", message: "Too many login attempts — try again later", ref: "AIVO-AUTH-429" } },
        { status: 429, ...(result.retryAfterSeconds ? { headers: { "retry-after": String(result.retryAfterSeconds) } } : {}) },
      );
    }
    if (result.status === 403 && result.code === "role_not_enabled") {
      // No `next` here. /signin/workspace-not-set-up explains itself only to a
      // web session or to the sealed notice cookie, and a cookieless client has
      // neither: following it would land on sign-in. The code and the message
      // are what a native client shows.
      return NextResponse.json(
        {
          status: "error",
          error: {
            code: "ROLE_NOT_ENABLED",
            message: "This workspace is not set up for your role yet. Contact your school or district administrator for help.",
            ref: "AIVO-AUTH",
          },
        },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { status: "error", error: { code: "LOGIN_FAILED", message: result.error, ref: "AIVO-AUTH" } },
      { status: result.status },
    );
  }
  return NextResponse.json({
    status: "success",
    data: {
      userId: result.userId,
      role: result.role,
      tenantId: result.tenantId,
      accessToken: result.accessToken,
      // Refresh token for secure on-device storage — native callers only (it
      // is only ever present when the native header was forwarded above).
      ...(isNative && result.refreshToken ? { refreshToken: result.refreshToken } : {}),
    },
  });
}
