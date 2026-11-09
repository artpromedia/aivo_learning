import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AgentWorkspace } from "@/components/iep-canonical/AgentWorkspace";

/**
 * IEP Agent workspace (canonical plane) — design_handoff_iep_agent
 * `03-agent-spec.md`. Three-panel desktop layout: mode/conversation left,
 * response + working area center, evidence drawer right. Flag-gated inside
 * `AgentWorkspace` itself (via the `/api/iep-canonical/*` proxy, which 403s
 * `IEP_CANONICAL_NOT_ENABLED` for a tenant that hasn't cut over) so this
 * page renders the honest "not enabled" state rather than a broken screen.
 */
export default async function IepAgentWorkspacePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <AgentWorkspace learnerId={learnerId} backHref={`/learners/${learnerId}/iep`} />;
}
