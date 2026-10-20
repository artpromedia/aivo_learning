import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ProjectWorkspace } from "@/components/learning-experience/ProjectWorkspace";

export default async function LearnerProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { projectId } = await params;
  return <ProjectWorkspace learnerId={user.id} projectId={projectId} />;
}
