import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled, serverAuthCapabilities } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell } from "@/components/auth/InnerAuthShell";
import { AccessStep } from "@/components/auth/AccessStep";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { RecoveryScreen } from "@/components/auth/clerk/RecoveryScreen";

/** N3 — recovery menu (capability-gated: never offers an uncertified door).
 *  Session-guarded like every other wizard step (history scrub). */
export default async function SigninRecoveryPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  const oneProduct = oneProductAccessEnabled();
  const content = <RecoveryScreen capabilities={serverAuthCapabilities()} emailOnly={accessEntryEnabled()} />;
  if (!oneProduct) return <InnerAuthScreenShell>{content}</InnerAuthScreenShell>;
  return (
    <AuthScreenShell oneProduct={oneProduct}>
      <AccessStep step="recovery">{content}</AccessStep>
    </AuthScreenShell>
  );
}
