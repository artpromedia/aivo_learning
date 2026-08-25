import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { MeetingPrep } from "@/components/family-iep/engage/MeetingPrep";

/**
 * `/family/:learnerId/meetings/next` — W5 §6.7 "Meeting preparation".
 * Renders the REAL next meeting from the guardian-authorized family
 * overview read (meetingType/status/agreedTime/purpose are the only
 * family-visible meeting fields), or its honest absence; the prep content
 * is authored guidance AROUND those real facts. See MeetingPrep's doc
 * comment.
 */
export default async function FamilyMeetingPrepPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to get ready for the meeting."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <MeetingPrep learnerId={learnerId} />;
}
