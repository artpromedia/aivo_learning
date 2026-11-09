import { redirect } from "next/navigation";
import { readMfaChallengeMethod } from "@/lib/auth/mfa-method";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { AuthScreenFrame } from "../AuthScreenFrame";
import { MfaForm, type MfaMethod } from "./MfaForm";

/**
 * /login/mfa — second factor. The password/SSO step sets a short-lived MFA
 * challenge cookie (plus the server-issued factor in a sibling cookie) and
 * redirects here. If the operator already has a fully verified session,
 * bounce to /platform.
 */
export default async function MfaPage() {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");

  // The factor identity-svc issued the challenge for — set server-side by
  // /api/auth/login, never client input. Unknown/absent falls back to the
  // email-OTP flow (the baseline factor).
  const method: MfaMethod = await readMfaChallengeMethod();

  return (
    <AuthScreenFrame>
      <MfaForm method={method} />
    </AuthScreenFrame>
  );
}
