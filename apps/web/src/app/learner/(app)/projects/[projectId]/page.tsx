import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { ProjectWorkspace } from "@/components/learning-experience/ProjectWorkspace";

export default async function LearnerProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { projectId } = await params;
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <div className={styles.page}><ProjectWorkspace learnerId={user.id} projectId={projectId} enabled={flags.learnerProjectsPortfolio} /></div>;
}
