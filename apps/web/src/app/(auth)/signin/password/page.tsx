import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { PasswordScreen } from "@/components/auth/clerk/PasswordScreen";

/** P — migrated password sign-in (Clerk password strategy). */
export default async function SigninPasswordPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <PasswordScreen />
    </AuthScreenShell>
  );
}
