import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled, serverAuthCapabilities } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { PhoneEntry } from "@/components/auth/clerk/PhoneEntry";

/**
 * C1 — phone entry (Clerk SMS-code flow). Route-level capability gate
 * (spec/03): any state other than "available" — policy off, uncertified,
 * stale certification — redirects to the start screen, so a deep link can
 * never reach a phone flow the environment does not certify.
 */
export default async function SigninPhonePage() {
  if (accessEntryEnabled()) redirect("/signin?adult=1");
  if (!clerkWebEnabled() || serverAuthCapabilities().methods.phone_code !== "available") {
    redirect("/signin");
  }
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <PhoneEntry />
    </AuthScreenShell>
  );
}
