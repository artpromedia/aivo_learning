import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { MeetingCenter } from "@/components/iep-canonical/MeetingCenter";

/**
 * Meeting Center (canonical plane) — `01-information-architecture.md`
 * `/learners/:learnerId/iep/meetings/:id`.
 */
export default async function MeetingCenterPage({
  params,
}: {
  params: Promise<{ learnerId: string; id: string }>;
}) {
  const { learnerId, id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <MeetingCenter learnerId={learnerId} meetingId={id} />;
}
