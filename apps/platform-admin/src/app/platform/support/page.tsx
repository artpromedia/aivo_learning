import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { SimpleConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.SupportRead]);
  return (
    <SimpleConsole
      title="Platform support"
      subtitle="Cross-tenant support tooling and escalation."
    />
  );
}
