import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AdultPortfolio } from "@/components/learning-experience/AdultPortfolio";

export default async function ParentPortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <AdultPortfolio />;
}
