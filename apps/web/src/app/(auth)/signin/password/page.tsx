import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { PasswordScreen } from "@/components/auth/clerk/PasswordScreen";

/** P — migrated password sign-in (Clerk password strategy). */
export default function SigninPasswordPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <PasswordScreen />
    </AuthScreenShell>
  );
}
