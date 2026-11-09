import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AddLearnerJourney } from "@/components/parent/billing/AddLearnerJourney";
import { ParentSectionHeader } from "@/components/parent/inner/ParentSectionHeader";

/**
 * Add-another-learner journey (design 03): pick the specific learner (never
 * a quantity), pick their plan, then review a signed 24-hour price quote and
 * give explicit price consent before checkout. The learner's household
 * position and discount are server-computed on the quote.
 */
export default async function AddLearnerPage({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learnerId } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6" data-testid="add-learner-root">
      <ParentSectionHeader
        level={1}
        title="Add another learner"
        description={
          <>
            Each learner gets their own individual learner subscription — and each additional learner
        earns your household a bigger discount, automatically.
          </>
        }
      />
      <AddLearnerJourney parentId={user.id} preselectedLearnerId={learnerId} />
    </div>
  );
}
