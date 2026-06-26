import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { SupportConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.SupportRead]);
  return <SupportConsole />;
}
