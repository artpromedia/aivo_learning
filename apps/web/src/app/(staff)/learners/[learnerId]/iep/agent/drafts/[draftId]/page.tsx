import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AgentDraftView } from "@/components/iep-canonical/AgentDraftView";

/**
 * One committed agent draft — the entity a typed Save-draft action created
 * (RT D2 screen 2: the post-commit link targets a real, navigable entity).
 * Authorization is server-side: iep-svc serves the draft only to staff on
 * the learner or the family creator, through the `/api/iep-canonical/*`
 * proxy gate.
 */
export default async function IepAgentDraftPage({ params }: { params: Promise<{ learnerId: string; draftId: string }> }) {
  const { learnerId, draftId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <AgentDraftView learnerId={learnerId} draftId={draftId} />;
}
