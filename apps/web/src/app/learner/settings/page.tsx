import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LearnerSettingsClient } from "@/components/learner/LearnerSettingsClient";

export default async function LearnerSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <LearnerSettingsClient user={user} />;
}
