import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { InnerAuthScreenShell } from "@/components/auth/InnerAuthShell";
import { AccessStep } from "@/components/auth/AccessStep";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { IdentityReview } from "@/components/auth/clerk/IdentityReview";

/**
 * N2 — the ONE generic identity-review screen (spec/08). Every 409
 * identity_review collision renders here identically; the client cannot
 * distinguish the collision kind, and neither can this route.
 */
export default function SigninReviewPage() {
  if (!clerkWebEnabled()) redirect("/signin");
  const oneProduct = oneProductAccessEnabled();
  const content = <IdentityReview variant="generic" oneProduct={oneProduct} />;
  if (!oneProduct) return <InnerAuthScreenShell>{content}</InnerAuthScreenShell>;
  return (
    <AuthScreenShell oneProduct={oneProduct}>
      <AccessStep step="review">{content}</AccessStep>
    </AuthScreenShell>
  );
}
