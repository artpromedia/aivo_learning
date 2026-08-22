/**
 * Clerk→MFA challenge binding for the control-plane rail (red-team P1-3).
 *
 * The dedicated exchange verifies the control-plane Clerk token and forces
 * the identity-svc MFA challenge; the session is only written by
 * /api/auth/mfa afterwards. This module carries the VERIFIED Clerk identity
 * across that hop in a sealed, strict, short-lived cookie tied to the exact
 * challenge token by hash — so the session that finally exists is anchored
 * to the Clerk identity that started it, and a password-rail challenge can
 * never pick up a stale Clerk binding (hash mismatch reads as absent).
 */
import { createHash } from "crypto";
import { cookies } from "next/headers";
import { openPlatformSession } from "./cookie-crypto";

export const CLERK_BINDING_COOKIE = "aivo_platform_clerk_binding";
const BINDING_TTL_MS = 5 * 60 * 1000;

export interface ClerkChallengeBinding {
  clerk: { issuer: string; subject: string; sessionId: string };
  challengeHash: string;
  at: number;
}

/**
 * Read + clear the binding for the challenge being redeemed. Returns the
 * Clerk identity ONLY when the sealed cookie is present, unexpired, and
 * hashes to this exact challenge token; anything else reads as absent (the
 * session then carries no Clerk anchor and is treated as password-origin).
 */
export async function consumeClerkChallengeBinding(
  challengeToken: string,
): Promise<ClerkChallengeBinding["clerk"] | null> {
  const store = await cookies();
  const raw = store.get(CLERK_BINDING_COOKIE)?.value;
  if (!raw) return null;
  store.delete(CLERK_BINDING_COOKIE);
  const opened = await openPlatformSession<ClerkChallengeBinding>(raw);
  if (
    !opened ||
    typeof opened.challengeHash !== "string" ||
    typeof opened.at !== "number" ||
    Date.now() - opened.at > BINDING_TTL_MS ||
    !opened.clerk ||
    typeof opened.clerk.issuer !== "string" ||
    typeof opened.clerk.subject !== "string" ||
    typeof opened.clerk.sessionId !== "string"
  ) {
    return null;
  }
  const expected = createHash("sha256").update(challengeToken).digest("hex");
  if (opened.challengeHash !== expected) return null;
  return opened.clerk;
}
