import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { TenantsConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.TenantRead]);
  return <TenantsConsole />;
}
