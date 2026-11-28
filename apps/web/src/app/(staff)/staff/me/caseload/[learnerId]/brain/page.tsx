import { DistrictBrainReview } from "@/components/brain/DistrictBrainReview";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { StaffPage } from "@/components/staff-iep/ui/StaffPage";
import { requireRole } from "@/lib/auth/session";
import { CASELOAD_BRAIN_REVIEW_ROLES } from "../../review-access";

export default async function CaseloadBrainReviewPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { user, allowed } = await requireRole([...CASELOAD_BRAIN_REVIEW_ROLES]);
  if (!allowed) return <RoleDenied user={user} />;
  const { learnerId } = await params;

  return (
    <StaffPage width="default">
      <DistrictBrainReview key={learnerId} learnerId={learnerId} />
    </StaffPage>
  );
}
