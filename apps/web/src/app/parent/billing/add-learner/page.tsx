import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AddLearnerJourney } from "@/components/parent/billing/AddLearnerJourney";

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
    <div className="mx-auto max-w-[760px] px-6 py-8 sm:px-8" data-testid="add-learner-root">
      <h1 className="mb-1 font-heading text-2xl font-bold text-ink">Add another learner</h1>
      <p className="mb-5 text-sm text-muted">
        Each learner gets their own individual learner subscription — and each additional learner
        earns your household a bigger discount, automatically.
      </p>
      <AddLearnerJourney parentId={user.id} preselectedLearnerId={learnerId} />
    </div>
  );
}
