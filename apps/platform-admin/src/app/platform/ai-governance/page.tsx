import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { SimpleConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.AiRead]);
  return (
    <SimpleConsole
      title="AI governance"
      subtitle="Model policies, safety incidents, and responsible-AI guardrails."
    />
  );
}
