import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { StagesClient } from "@/components/learner/StagesClient";
import { getLocale } from "next-intl/server";

export default async function StagesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <StagesClient learnerId={user.id} sessionUserId={user.id} language={await getLocale()} />;
}
