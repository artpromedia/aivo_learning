import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { LearnerPortfolioStage } from "@/components/learner/portfolio/LearnerPortfolioStage";

export default async function LearnerPortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <LearnerPortfolioStage learnerId={user.id} enabled={flags.learnerProjectsPortfolio} />;
}
