import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { SsoScreen } from "@/components/auth/clerk/SsoScreen";

/** J — enterprise SSO discovery (unchanged identity-svc backend, new shell).
 *  Session-guarded like every other wizard step (history scrub). */
export default async function SigninSsoPage() {
  if (accessEntryEnabled()) redirect("/signin?adult=1");
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <SsoScreen />
    </AuthScreenShell>
  );
}
