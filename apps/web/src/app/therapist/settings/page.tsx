import { PermissionDenied } from "@/components/states/PermissionDenied";
import { TherapistSettingsClient } from "@/components/therapist/TherapistSettingsClient";
import { requireRole } from "@/lib/auth/session";

export default async function TherapistSettingsPage() {
  const { user, allowed } = await requireRole(["therapist"]);
  if (!allowed) return <PermissionDenied />;
  return <TherapistSettingsClient user={user} />;
}
