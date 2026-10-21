import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { DownloadsExperience } from "@/components/learning-experience/DownloadsExperience";

export default async function LearnerDownloadsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <DownloadsExperience learnerId={user.id} enabled={flags.offlineLearningPackages} />;
}
