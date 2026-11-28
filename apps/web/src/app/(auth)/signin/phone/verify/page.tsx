import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled, serverAuthCapabilities } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { PhoneVerify } from "@/components/auth/clerk/PhoneVerify";

/** C2 — SMS code verification. Same capability gate as the entry route, plus
 *  the history-scrub session guard (a live session bounces forward). */
export default async function SigninPhoneVerifyPage() {
  if (accessEntryEnabled()) redirect("/signin?adult=1");
  if (!clerkWebEnabled() || serverAuthCapabilities().methods.phone_code !== "available") {
    redirect("/signin");
  }
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <PhoneVerify />
    </AuthScreenShell>
  );
}
