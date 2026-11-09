import { MeasurementProtocolList } from "@/components/measurement/MeasurementProtocolList";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

export default async function DistrictMeasurementPage() {
  const { user, allowed } = await requireRole(["district_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <MeasurementProtocolList />;
}
