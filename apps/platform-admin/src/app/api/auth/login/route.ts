import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { platformLogin } from "@/lib/auth/identity";
import { writePlatformSession } from "@/lib/auth/session";
import { SESSION } from "@/lib/env";
import type { PlatformSession } from "@/lib/auth/claims";

const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";
const MFA_METHOD_COOKIE = "aivo_platform_mfa_method";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  if (!body.email || !body.password) {
    return NextResponse.json({ error: "Email and password required." }, { status: 400 });
  }

  const result = await platformLogin({ email: body.email, password: body.password });

  if (!result.ok) {
    // Non-disclosing message for the role gate: do not confirm the account exists
    // elsewhere; just deny access to the control plane.
    const msg =
      result.error === "ROLE_NOT_AUTHORIZED"
        ? "This account is not authorized for the platform control plane."
        : result.error === "INVALID_CREDENTIALS"
          ? "Invalid credentials."
          : "Sign-in is temporarily unavailable.";
    return NextResponse.json({ error: msg }, { status: result.status });
  }

  if (result.mfaPending) {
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
    return NextResponse.json({ next: "/login/mfa" });
  }

  // MFA already satisfied at the IdP — write the isolated, audience-pinned session.
  const session: PlatformSession = {
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId ?? null,
    accessToken: result.accessToken,
    permissions: result.permissions,
    name: result.name,
    email: body.email,
    audience: SESSION.audience,
    issuer: SESSION.issuer,
    mfa: true,
    assuranceLevel: "aal2",
    issuedAt: Math.floor(Date.now() / 1000),
  };
  await writePlatformSession(session);
  return NextResponse.json({ next: "/platform" });
}
