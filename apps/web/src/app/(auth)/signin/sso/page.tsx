import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { SsoScreen } from "@/components/auth/clerk/SsoScreen";

/** J — enterprise SSO discovery (unchanged identity-svc backend, new shell). */
export default function SigninSsoPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <SsoScreen />
    </AuthScreenShell>
  );
}
