import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { EmailEntry } from "@/components/auth/clerk/EmailEntry";

/** B1 — email entry (Clerk email-code flow). Legacy deployments have no such route. */
export default async function SigninEmailPage() {
  if (accessEntryEnabled()) redirect("/signin?adult=1");
  if (!clerkWebEnabled()) redirect("/signin");
  await redirectForwardIfSignedIn();
  return (
    <AuthScreenShell>
      <EmailEntry />
    </AuthScreenShell>
  );
}
