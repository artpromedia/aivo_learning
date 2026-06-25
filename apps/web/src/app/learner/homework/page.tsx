import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { HomeworkHelperClient } from "@/components/learner/HomeworkHelperClient";

export default async function HomeworkHelperPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <HomeworkHelperClient learnerId={user.id} />;
}
