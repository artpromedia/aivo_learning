import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { EmailEntry } from "@/components/auth/clerk/EmailEntry";

/** B1 — email entry (Clerk email-code flow). Legacy deployments have no such route. */
export default function SigninEmailPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <EmailEntry />
    </AuthScreenShell>
  );
}
