import { redirect } from "next/navigation";
import { clerkSmsEnabled, clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { PhoneVerify } from "@/components/auth/clerk/PhoneVerify";

/** C2 — SMS code verification. */
export default function SigninPhoneVerifyPage() {
  if (!clerkWebEnabled() || !clerkSmsEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <PhoneVerify />
    </AuthScreenShell>
  );
}
