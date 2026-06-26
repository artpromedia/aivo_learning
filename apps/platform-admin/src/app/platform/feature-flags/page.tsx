import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { FeatureFlagsConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.FeatureFlagsRead]);
  return <FeatureFlagsConsole />;
}
