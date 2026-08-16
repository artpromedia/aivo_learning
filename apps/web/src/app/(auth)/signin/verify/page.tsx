import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { MfaScreen } from "@/components/auth/clerk/MfaScreen";

/** M — adult MFA second factor (totp / sms / backup code). */
export default function SigninMfaPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <MfaScreen />
    </AuthScreenShell>
  );
}
