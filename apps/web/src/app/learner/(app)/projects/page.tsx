import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ProjectsExperience } from "@/components/learning-experience/ProjectsExperience";

export default async function LearnerProjectsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <ProjectsExperience learnerId={user.id} />;
}
