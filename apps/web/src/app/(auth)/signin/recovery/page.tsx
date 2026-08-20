import { redirect } from "next/navigation";
import { clerkWebEnabled, serverAuthCapabilities } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { RecoveryScreen } from "@/components/auth/clerk/RecoveryScreen";

/** N3 — recovery menu (capability-gated: never offers an uncertified door). */
export default function SigninRecoveryPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <RecoveryScreen capabilities={serverAuthCapabilities()} />
    </AuthScreenShell>
  );
}
