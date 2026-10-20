import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PortfolioExperience } from "@/components/learning-experience/PortfolioExperience";

export default async function LearnerPortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6"><PortfolioExperience learnerId={user.id} /></div>;
}
