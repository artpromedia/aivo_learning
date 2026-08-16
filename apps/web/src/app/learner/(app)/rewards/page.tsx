import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { RewardsClient } from "@/components/learner/RewardsClient";

export default async function RewardsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <RewardsClient learnerId={user.id} />;
}
