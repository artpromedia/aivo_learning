import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { AiGovernanceConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.AiRead]);
  return <AiGovernanceConsole />;
}
