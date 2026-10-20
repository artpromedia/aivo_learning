import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import * as api from "@/lib/api";
import { AdultSupportRequests } from "@/components/learning-experience/AdultSupportRequests";

export default async function ParentSupportRequestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const roster = await api.listLearnersForParent(user.id);
  const learners = roster.status === "success"
    ? (roster.data ?? []).map((learner) => ({
        id: learner.id,
        name: `${learner.firstName} ${learner.lastName}`.trim(),
      }))
    : [];
  return <AdultSupportRequests learners={learners} />;
}
