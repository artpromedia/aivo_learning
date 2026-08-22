import { createHash } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { platformClerkExchange } from "@/lib/auth/identity";
import { sealPlatformSession } from "@/lib/auth/cookie-crypto";
import { CLERK_BINDING_COOKIE } from "@/lib/auth/clerk-binding";

/**
 * Control-plane Clerk session bridge (red-team WS-R2).
 *
 * POST — the admin host's own Clerk UI (dedicated instance, mounted when
 * NEXT_PUBLIC_PLATFORM_CLERK_ENABLED lights the sign-in entry) presents its
 * Clerk session token as a Bearer header. This handler forwards it to
 * identity-svc's dedicated platform exchange, which enforces the platform
 * instance pinning, the pre-existing privileged identity link, the platform
 * role, and forced MFA. On mfaPending the SAME challenge cookie + /login/mfa
 * rail as the password path takes over, and only /api/auth/mfa ever writes
 * the host-only, audience-pinned aivo_platform_session (aal2).
 *
 * DARK BY DEFAULT: with PLATFORM_CLERK_ENABLED unset this route answers a
 * non-disclosing 404 (mirrors identity-svc's own posture), so the customer
 * Clerk rollout ships nothing reachable on the control plane.
 *
 * The customer aivo_session is never read, never accepted, and never
 * written here — no shared cookie, no shared audience (§4).
 */
const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";

export async function POST(req: NextRequest) {
  if (process.env.PLATFORM_CLERK_ENABLED !== "true") {
    return new NextResponse("Not Found", { status: 404, headers: { "content-type": "text/plain" } });
  }

  const auth = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (!m) return NextResponse.json({ error: "Sign-in required." }, { status: 401 });

  const result = await platformClerkExchange(m[1]!);

  if (!result.ok) {
    const msg =
      result.error === "LINK_REQUIRED"
        ? "This account is not yet provisioned for the control plane. Contact platform operations."
        : result.error === "ROLE_NOT_AUTHORIZED"
          ? "This account is not authorized for the platform control plane."
          : result.error === "INVALID_CREDENTIALS"
            ? "Sign-in could not be verified. Sign in again."
            : "Sign-in is temporarily unavailable.";
    return NextResponse.json({ error: msg }, { status: result.status });
  }

  if (result.mfaPending) {
    // The exchange must have named the verified Clerk identity (P1-3): the
    // eventual session is anchored to it, so a challenge without it is
    // refused rather than minting an unanchored Clerk-origin session.
    if (!result.clerk) {
      return NextResponse.json({ error: "Sign-in is temporarily unavailable." }, { status: 502 });
    }
    const store = await cookies();
    store.set(MFA_CHALLENGE_COOKIE, result.challengeToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 300,
    });
    // The verified Clerk binding rides its own SEALED cookie, tied to this
    // exact challenge by hash — /api/auth/mfa writes it into the session
    // only when the redeemed challenge matches (red-team P1-3).
    store.set(
      CLERK_BINDING_COOKIE,
      await sealPlatformSession({
        clerk: result.clerk,
        challengeHash: createHash("sha256").update(result.challengeToken).digest("hex"),
        at: Date.now(),
      }),
      { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 300 },
    );
    return NextResponse.json({ next: "/login/mfa" });
  }

  // Unreachable while identity-svc forces MFA for every platform role
  // (MFA_FORCED_ROLES). If policy ever changes upstream, fail SAFE: this
  // handler must never mint an aal2 session no MFA step actually earned.
  return NextResponse.json(
    { error: "Multi-factor verification is required for the control plane." },
    { status: 502 },
  );
}
