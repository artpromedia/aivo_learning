import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyRequestTracker } from "@/components/family-iep/engage/FamilyRequestTracker";

/**
 * `/family/:learnerId/requests/:requestId` — W5 §6.5 "Track my request".
 *
 * Reads the persisted B06 family request and its history; the parent's
 * reply, amend and withdraw writes go through the canonical transitions.
 */
export default async function FamilyTrackRequestPage({
  params,
}: {
  params: Promise<{ learnerId: string; requestId: string }>;
}) {
  const { learnerId, requestId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to view this page."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <FamilyRequestTracker learnerId={learnerId} requestId={requestId} />;
}
