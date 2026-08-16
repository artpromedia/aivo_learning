import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { EmailVerify } from "@/components/auth/clerk/EmailVerify";

/** B2 — email code verification. */
export default function SigninEmailVerifyPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <EmailVerify />
    </AuthScreenShell>
  );
}
