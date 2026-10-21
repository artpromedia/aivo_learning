import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { ProjectsExperience } from "@/components/learning-experience/ProjectsExperience";

export default async function LearnerProjectsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <ProjectsExperience learnerId={user.id} enabled={flags.learnerProjectsPortfolio} />;
}
