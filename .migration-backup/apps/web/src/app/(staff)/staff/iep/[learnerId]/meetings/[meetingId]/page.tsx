import { MeetingCenter } from "@/components/iep-canonical/MeetingCenter";

/**
 * W4 §7.1 — Meeting workspace (`/staff/iep/:learnerId/meetings/:meetingId`),
 * composing the real `MeetingCenter` machine: participants + excusal
 * readback (with its documented no-list-route session scoping), the
 * server-evaluated readiness read (`GET /meetings/:id/readiness`), and
 * human-recorded decisions.
 */
export default async function StaffIepMeetingPage({
  params,
}: {
  params: Promise<{ learnerId: string; meetingId: string }>;
}) {
  const { learnerId, meetingId } = await params;
  return <MeetingCenter learnerId={learnerId} meetingId={meetingId} />;
}
