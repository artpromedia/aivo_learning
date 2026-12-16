import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell } from "@/components/auth/InnerAuthShell";
import { AccessStep } from "@/components/auth/AccessStep";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { MfaScreen } from "@/components/auth/clerk/MfaScreen";

/** M — adult MFA second factor (totp / sms / backup code). */
export default async function SigninMfaPage({ searchParams }: {searchParams: Promise<{flow?: string}>}) {
  if (!clerkWebEnabled()) redirect("/signin");
  const invitation = accessEntryEnabled() && (await searchParams).flow === "invitation";
  if (!invitation) await redirectForwardIfSignedIn();
  const oneProduct = oneProductAccessEnabled();
  const content = <MfaScreen emailOnly={accessEntryEnabled()} invitation={invitation} />;
  if (!oneProduct) return <InnerAuthScreenShell>{content}</InnerAuthScreenShell>;
  return (
    <AuthScreenShell oneProduct={oneProduct}>
      <AccessStep step="verify">{content}</AccessStep>
    </AuthScreenShell>
  );
}
