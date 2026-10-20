import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import * as api from "@/lib/api";
import { AdultPortfolio } from "@/components/learning-experience/AdultPortfolio";

export default async function ParentPortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const roster = await api.listLearnersForParent(user.id);
  const learners = roster.status === "success"
    ? (roster.data ?? []).map((learner) => ({
        id: learner.id,
        name: `${learner.firstName} ${learner.lastName}`.trim(),
      }))
    : [];
  return <AdultPortfolio learners={learners} />;
}
