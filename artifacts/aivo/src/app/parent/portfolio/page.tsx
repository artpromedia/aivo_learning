import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import * as api from "@/lib/api";
import { AdultPortfolio } from "@/components/learning-experience/AdultPortfolio";

export default async function ParentPortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  const roster = await api.listLearnersForParent(user.id);
  const learners = roster.status === "success"
    ? (roster.data ?? []).map((learner) => ({
        id: learner.id,
        name: `${learner.firstName} ${learner.lastName}`.trim(),
      }))
    : [];
  return <ParentPageSurface><AdultPortfolio learners={learners} enabled={flags.learnerProjectsPortfolio} /></ParentPageSurface>;
}
