import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { MfaScreen } from "@/components/auth/clerk/MfaScreen";

/** M — adult MFA second factor (totp / sms / backup code). */
export default async function SigninMfaPage({ searchParams }: {searchParams: Promise<{flow?: string}>}) {
  if (!clerkWebEnabled()) redirect("/signin");
  const invitation = accessEntryEnabled() && (await searchParams).flow === "invitation";
  if (!invitation) await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <MfaScreen emailOnly={accessEntryEnabled()} invitation={invitation} />
    </AuthScreenShell>
  );
}
