import "server-only";
import { cookies } from "next/headers";

/**
 * The second factor identity-svc issued the pending challenge for, read from
 * the server-set `aivo_platform_mfa_method` cookie (never client input).
 * Unknown/absent falls back to the email-OTP baseline factor.
 */
export async function readMfaChallengeMethod(): Promise<"email" | "webauthn" | "totp"> {
  const raw = (await cookies()).get("aivo_platform_mfa_method")?.value;
  return raw === "webauthn" || raw === "totp" ? raw : "email";
}
