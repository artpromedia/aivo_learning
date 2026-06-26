import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { CollaborationLimitsConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.BillingManage]);
  return <CollaborationLimitsConsole />;
}
