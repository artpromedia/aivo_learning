import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { MfaScreen } from "@/components/auth/clerk/MfaScreen";

/** M — adult MFA second factor (totp / sms / backup code). */
export default async function SigninMfaPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <MfaScreen />
    </AuthScreenShell>
  );
}
