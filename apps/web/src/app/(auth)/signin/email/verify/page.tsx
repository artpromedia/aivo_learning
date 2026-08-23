import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { EmailVerify } from "@/components/auth/clerk/EmailVerify";

/** B2 — email code verification. A live session bounces forward (history
 *  scrub): after a successful exchange, Back re-requesting this document must
 *  redirect, not re-render a dead verify screen. */
export default async function SigninEmailVerifyPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <EmailVerify />
    </AuthScreenShell>
  );
}
