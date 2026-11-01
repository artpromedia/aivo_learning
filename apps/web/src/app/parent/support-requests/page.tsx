import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { ParentSupportRequests } from "@/components/learning-experience/ParentSupportRequests";

export default async function ParentSupportRequestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <ParentSupportRequests actorId={user.id} enabled={flags.learnerVoice} />;
}
