import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { StagesClient } from "@/components/learner/StagesClient";

export default async function StagesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <StagesClient learnerId={user.id} />;
}
