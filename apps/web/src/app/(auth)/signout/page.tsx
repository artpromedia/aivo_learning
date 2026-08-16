import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { SignOutScreen } from "@/components/auth/clerk/SignOutScreen";

/**
 * Sign-out finisher. signOutAction lands here AFTER clearing the AIVO
 * cookies so the Clerk browser session ends too; legacy deployments have no
 * Clerk session to end and go straight back to /signin.
 */
export default function SignOutPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <SignOutScreen />
    </AuthScreenShell>
  );
}
