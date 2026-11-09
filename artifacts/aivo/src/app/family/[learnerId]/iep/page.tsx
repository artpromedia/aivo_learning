import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyIepCanonical } from "@/components/iep-canonical/FamilyIepCanonical";

/**
 * `/family/:learnerId/iep` — the canonical parent/guardian IEP experience
 * (design_handoff_iep_agent `01-information-architecture.md` "Parent /
 * student scope"). This is a NEW route (the existing legacy parent surface
 * lives at `/parent/learners/:learnerId/iep` and is untouched) so there is
 * no legacy fallback here: while `iep_canonical_cutover` is off for this
 * family's district, `FamilyIepCanonical` renders the honest "not enabled"
 * state rather than partial or fabricated data.
 */
export default async function FamilyIepPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to view this plan."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <FamilyIepCanonical learnerId={learnerId} />;
}
