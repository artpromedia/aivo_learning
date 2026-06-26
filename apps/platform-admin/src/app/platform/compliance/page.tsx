import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { ComplianceConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.ComplianceRead]);
  return <ComplianceConsole />;
}
