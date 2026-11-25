import { Permission, hasPermission } from "@aivo/security/permissions";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { OrderHandoff } from "../../OrderHandoff";
import { REGISTER } from "../../launch-model";

export default async function DistrictProvisionPage({ params }: { params: Promise<{dealId: string; orderId: string}> }) {
  const session = await requireConsole("leads");
  const { dealId, orderId } = await params;
  return <>
    <PageHeader eyebrow="OPS2" title="Provision a district" subtitle="Check the signed order before creating seats or sending access."
      actions={<ButtonLink href={REGISTER} variant="secondary">Contract register</ButtonLink>} />
    <OrderHandoff key={orderId} dealId={dealId} orderId={orderId} screen="OPS2" operator={operatorOf(session)}
      canManage={mayManage(session, "leads")} canCreate={hasPermission(session.permissions, Permission.TenantWrite)} />
  </>;
}
