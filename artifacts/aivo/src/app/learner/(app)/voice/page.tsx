import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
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
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <div className={styles.page}><VoiceExperience learnerId={user.id} enabled={flags.learnerVoice} {...params} /></div>;
}
