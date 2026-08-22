import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { platformVerifyMfa } from "@/lib/auth/identity";
import { writePlatformSession } from "@/lib/auth/session";
import { consumeClerkChallengeBinding } from "@/lib/auth/clerk-binding";
import { SESSION } from "@/lib/env";
import type { PlatformSession } from "@/lib/auth/claims";

/** Clerk-origin sessions never outlive the access token validated at
 *  exchange time (aivoTokenTtlSeconds parity — red-team P1-3). */
const CLERK_SESSION_MAX_AGE_SECONDS = 15 * 60;

const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const store = await cookies();
  const challengeToken = store.get(MFA_CHALLENGE_COOKIE)?.value;
  if (!challengeToken) {
    return NextResponse.json({ error: "Challenge expired. Sign in again." }, { status: 440 });
  }
  if (!body.code) return NextResponse.json({ error: "Code required." }, { status: 400 });

  const result = await platformVerifyMfa(challengeToken, body.code);
  if (!result.ok) {
    const msg =
      result.error === "ROLE_NOT_AUTHORIZED"
        ? "This account is not authorized for the platform control plane."
        : "Verification failed.";
    return NextResponse.json({ error: msg }, { status: result.status });
  }

  store.delete(MFA_CHALLENGE_COOKIE);

  // Clerk rail (P1-3): a sealed binding tied to THIS challenge anchors the
  // session to the verified control-plane Clerk identity, marks the
  // provider, and caps the cookie to the validated token's lifetime. A
  // password-rail challenge has no binding and is unaffected.
  const clerkBinding = await consumeClerkChallengeBinding(challengeToken);

  const session: PlatformSession = {
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId ?? null,
    accessToken: result.accessToken,
    permissions: result.permissions,
    name: result.name,
    audience: SESSION.audience,
    issuer: SESSION.issuer,
    mfa: true,
    assuranceLevel: "aal2",
    issuedAt: Math.floor(Date.now() / 1000),
    ...(clerkBinding ? { provider: "clerk" as const, clerk: clerkBinding } : {}),
  };
  await writePlatformSession(
    session,
    clerkBinding ? { maxAgeSeconds: CLERK_SESSION_MAX_AGE_SECONDS } : undefined,
  );
  return NextResponse.json({ next: "/platform" });
}
