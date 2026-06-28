import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { CollaborationLimitsClient } from "./CollaborationLimitsClient";

/**
 * /platform/collaboration-limits — a FORM console (not a table). Provisions the
 * per-learner care-team seat limits for an Enterprise contract. Every role must
 * be set explicitly; the resolver denies parent-managed invitations until then.
 */
export default async function CollaborationLimitsPage() {
  const session = await requireConsole("collaboration-limits");
  const canManage = mayManage(session, "collaboration-limits");

  return (
    <>
      <PageHeader
        title="Collaboration limits"
        subtitle="Per-learner care-team seats for an Enterprise contract — provisioned explicitly per role."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <CollaborationLimitsClient canManage={canManage} />
    </>
  );
}
