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
    return NextResponse.json({ error: "FIELDS_REQUIRED" }, { status: 400 });
  }

  const result = await platformLogin({ email: body.email, password: body.password });

  if (!result.ok) {
    // Stable, non-disclosing error CODES (never prose): the client maps each
    // code to a sentence from its `errors` catalog in the operator's language,
    // and the role gate still does not confirm the account exists elsewhere.
    const code =
      result.error === "ROLE_NOT_AUTHORIZED"
        ? "ROLE_NOT_AUTHORIZED"
        : result.error === "INVALID_CREDENTIALS"
          ? "INVALID_CREDENTIALS"
          : "UNAVAILABLE";
    return NextResponse.json({ error: code }, { status: result.status });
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
