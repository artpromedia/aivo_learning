import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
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
  const enabled = await isWebTenantFlagEnabled(user.tenantId, "learnerVoice");
  // Design sweep P7: the page draws its own learner Stage surface (LearnerStagePage).
  return <VoiceExperience learnerId={user.id} enabled={enabled} {...params} />;
}
