import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { IdentityReview } from "@/components/auth/clerk/IdentityReview";

/**
 * N2 — the ONE generic identity-review screen (spec/08). Every 409
 * identity_review collision renders here identically; the client cannot
 * distinguish the collision kind, and neither can this route.
 */
export default function SigninReviewPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  return (
    <AuthScreenShell>
      <IdentityReview variant="generic" />
    </AuthScreenShell>
  );
}
