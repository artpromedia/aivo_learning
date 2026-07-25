import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ParentIepReview } from "@/components/iep/parent/ParentIepReview";

/**
 * Parent IEP tab — the plain-language review + consent + signature surface
 * (ADR 0010 parent mode). Server component so the session user id reaches the
 * client, letting it hide signature rows that belong to other team members.
 * Learner access was already resolved by the [learnerId] layout.
 */
export default async function ParentIepPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <ParentIepReview learnerId={learnerId} userId={user.id} />;
}
