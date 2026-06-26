import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { SecurityConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.SecurityRead]);
  return <SecurityConsole />;
}
