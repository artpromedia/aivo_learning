import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { VoiceExperience } from "@/components/learning-experience/VoiceExperience";

export default async function LearnerVoicePage({
  searchParams,
}: {
  searchParams: Promise<{
    objectiveId?: string;
    objectiveLabel?: string;
    projectId?: string;
    workKind?: string;
    workId?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const params = await searchParams;
  return <VoiceExperience learnerId={user.id} {...params} />;
}
