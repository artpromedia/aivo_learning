import { requireConsole, mayManage } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { DealWorkspaceClient } from "./DealWorkspaceClient";

/**
 * /platform/leads/[leadId]/deal — the deal, versioned quotes and order behind
 * one sales lead. Same `leads` console gate; record actions follow the
 * server's capabilities and admin-svc re-authorizes each mutation.
 */
export default async function DealWorkspacePage({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const session = await requireConsole("leads");
  const canManage = mayManage(session, "leads");
  return (
    <>
      <PageHeader
        title="Deal & order"
        subtitle="Quote revisions, commercial authorization, fulfillment and activation for this lead — each shown as its own state. A lead marked won is not a paid or active order."
        actions={
          <>
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink href="/platform/leads" variant="secondary">Sales inbox</ButtonLink>
          </>
        }
      />
      <DealWorkspaceClient leadId={leadId} canManage={canManage} />
    </>
  );
}
