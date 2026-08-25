import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { TrackRequestAbsent } from "@/components/family-iep/engage/TrackRequestAbsent";

/**
 * `/family/:learnerId/requests/:requestId` — W5 §6.5 "Track my request".
 *
 * HONEST ABSENT STATE by design: the request wizard cannot file anything
 * (no family-scoped change-request write exists on the canonical plane), so
 * there is no server entity behind `requestId` to read a status from. This
 * route renders that truth instead of a fabricated timeline — see
 * TrackRequestAbsent and the endpoint-gap entry in
 * docs/design-implementation/backend-dependency-ledger.md.
 */
export default async function FamilyTrackRequestPage({
  params,
}: {
  params: Promise<{ learnerId: string; requestId: string }>;
}) {
  const { learnerId } = await params;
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
  return <TrackRequestAbsent learnerId={learnerId} />;
}
