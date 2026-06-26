import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { AuditConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.AuditRead]);
  return <AuditConsole />;
}
