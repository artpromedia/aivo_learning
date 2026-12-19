import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { ProjectsExperience } from "@/components/learning-experience/ProjectsExperience";

export default async function LearnerProjectsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  // Design sweep P7: the page draws its own learner Stage surface (LearnerStagePage).
  return <ProjectsExperience learnerId={user.id} enabled={flags.learnerProjectsPortfolio} />;
}
