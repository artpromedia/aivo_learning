import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AdultSupportRequests } from "@/components/learning-experience/AdultSupportRequests";

export default async function ParentSupportRequestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <AdultSupportRequests />;
}
