import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { CollaborationLimitsView } from "@/components/admin/CollaborationLimitsView";

// Platform-admin-only console. The shared PlatformGate component moved out with
// the Platform Admin extraction (apps/platform-admin); this surface keeps the
// same inline server role-gate (platform_admin only) for enterprise-contract
// collaboration-limit provisioning. Follow-up: port this surface to apps/platform-admin.
export default async function AdminCollaborationLimitsPage() {
  const user = await getCurrentUser();
  if (user?.role !== "platform_admin") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return <CollaborationLimitsView />;
}
