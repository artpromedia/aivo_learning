import { getTranslations } from "next-intl/server";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { DealWorkspaceClient } from "./DealWorkspaceClient";

/**
 * /platform/leads/[leadId]/deal — the deal, versioned quotes and order behind
 * one sales lead. Same `leads` console gate; record actions follow the
 * server's capabilities and admin-svc re-authorizes each mutation.
 */
export default async function DealWorkspacePage({ params }: { params: Promise<{ leadId: string }> }) {
  const tb = await getTranslations("platformB.deal");
  const { leadId } = await params;
  const session = await requireConsole("leads");
  const canManage = mayManage(session, "leads");
  const canAuthorize = hasPermission(session.permissions, Permission.BillingManage);
  const canCreateTenant = hasPermission(session.permissions, Permission.TenantWrite);
  const operator = operatorOf(session);
  return (
    <>
      <PageHeader
        title={tb("title")}
        subtitle={tb("subtitle")}
        actions={
          <>
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink href="/platform/leads" variant="secondary">{tb("salesInbox")}</ButtonLink>
          </>
        }
      />
      <DealWorkspaceClient
        leadId={leadId}
        canManage={canManage}
        operator={operator}
        canAuthorize={canAuthorize}
        canCreateTenant={canCreateTenant}
      />
    </>
  );
}
