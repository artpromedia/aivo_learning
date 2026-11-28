import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled, serverAuthCapabilities } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { RecoveryScreen } from "@/components/auth/clerk/RecoveryScreen";

/** N3 — recovery menu (capability-gated: never offers an uncertified door).
 *  Session-guarded like every other wizard step (history scrub). */
export default async function SigninRecoveryPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <RecoveryScreen capabilities={serverAuthCapabilities()} emailOnly={accessEntryEnabled()} />
    </AuthScreenShell>
  );
}
