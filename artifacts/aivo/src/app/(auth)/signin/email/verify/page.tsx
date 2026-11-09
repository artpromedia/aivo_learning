import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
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
