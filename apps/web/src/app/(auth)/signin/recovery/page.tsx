import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { RecoveryScreen } from "@/components/auth/clerk/RecoveryScreen";

/** R — recovery menu. */
export default function SigninRecoveryPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <RecoveryScreen />
    </AuthScreenShell>
  );
}
