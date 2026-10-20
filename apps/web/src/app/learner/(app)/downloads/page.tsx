import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { DownloadsExperience } from "@/components/learning-experience/DownloadsExperience";

export default async function LearnerDownloadsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <DownloadsExperience learnerId={user.id} />;
}
