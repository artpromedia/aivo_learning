import { ButtonLink, PageHeader } from "@/components/primitives";
import { requireConsole, operatorOf } from "@/lib/auth/console";
import { OrderHandoff } from "../../../OrderHandoff";
import { REGISTER } from "../../../launch-model";

export default async function DistrictReadinessPage({ params }: { params: Promise<{dealId: string; orderId: string}> }) {
  const session = await requireConsole("leads");
  const { dealId, orderId } = await params;
  return <>
    <PageHeader eyebrow="OPS3" title="District readiness" subtitle="Track each handoff from the signed order to the first learner start."
      actions={<ButtonLink href={REGISTER} variant="secondary">Contract register</ButtonLink>} />
    <OrderHandoff key={orderId} dealId={dealId} orderId={orderId} screen="OPS3" operator={operatorOf(session)}
      canCreate={false} canManage={false} />
  </>;
}
