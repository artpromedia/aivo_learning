import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import { isIepCanonicalEnabledForTenant } from "@/server/services/iep/cutover";
import { ParentIepReview } from "@/components/iep/parent/ParentIepReview";

/**
 * Parent IEP tab — the plain-language Living IEP work surface
 * (ADR 0010 parent mode + canonical family-request, private-draft, and
 * writing-assistance integration when `iep_canonical_cutover` is active).
 * Learner access was already resolved by the [learnerId] layout.
 */
export default async function ParentIepPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (await isIepCanonicalEnabledForTenant(user.tenantId)) redirect(`/family/${encodeURIComponent(learnerId)}/iep`);
  return <ParentIepReview learnerId={learnerId} userId={user.id} rebuilt={await oneProductIepEnabled()} />;
}
