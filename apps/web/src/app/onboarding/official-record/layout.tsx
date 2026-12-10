import { getSession } from "@/lib/auth/session";
import { ReviewOwnerBoundary } from "@/components/iep/OfficialReviewOwner";

export default async function OfficialRecordLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const owner = session?.role === "parent" && !session.impersonator
    ? { userId: session.userId, tenantId: session.tenantId, role: session.role } : null;
  return <ReviewOwnerBoundary owner={owner}>{children}</ReviewOwnerBoundary>;
}
