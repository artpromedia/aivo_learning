import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { PasswordScreen } from "@/components/auth/clerk/PasswordScreen";

/** P — migrated password sign-in (Clerk password strategy). */
export default async function SigninPasswordPage() {
  if (accessEntryEnabled()) redirect("/signin?adult=1");
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <PasswordScreen />
    </AuthScreenShell>
  );
}
