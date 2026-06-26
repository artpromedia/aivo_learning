import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { SystemHealthConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.PlatformRead]);
  return <SystemHealthConsole />;
}
