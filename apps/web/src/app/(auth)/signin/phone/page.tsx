import { redirect } from "next/navigation";
import { clerkSmsEnabled, clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { PhoneEntry } from "@/components/auth/clerk/PhoneEntry";

/** C1 — phone entry (Clerk SMS-code flow). */
export default function SigninPhonePage() {
  if (!clerkWebEnabled() || !clerkSmsEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <PhoneEntry />
    </AuthScreenShell>
  );
}
