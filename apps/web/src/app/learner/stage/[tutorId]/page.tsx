import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TutorStageClient } from "@/components/learner/TutorStageClient";

export default async function TutorStagePage({ params }: { params: Promise<{ tutorId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { tutorId } = await params;
  return <TutorStageClient learnerId={user.id} tutorId={tutorId} />;
}
