import { MeasurementProtocolDetail } from "@/components/measurement/MeasurementProtocolDetail";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

export default async function DistrictMeasurementProtocolPage({
  params,
}: {
  params: Promise<{ protocolId: string }>;
}) {
  const { user, allowed } = await requireRole(["district_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  const { protocolId } = await params;
  return <MeasurementProtocolDetail protocolId={protocolId} />;
}
