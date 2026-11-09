import { CaregiverSettingsClient } from "@/components/caregiver/CaregiverSettingsClient";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { requireRole } from "@/lib/auth/session";

export default async function CaregiverSettingsPage() {
  const { user, allowed } = await requireRole(["caregiver"]);
  if (!allowed) return <PermissionDenied />;
  return <CaregiverSettingsClient user={user} />;
}
