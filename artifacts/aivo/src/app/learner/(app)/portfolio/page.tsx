import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { PortfolioExperience } from "@/components/learning-experience/PortfolioExperience";

export default async function LearnerPortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <div className={styles.page}><div className="mx-auto max-w-4xl px-4 py-6 sm:px-6"><PortfolioExperience learnerId={user.id} enabled={flags.learnerProjectsPortfolio} /></div></div>;
}
