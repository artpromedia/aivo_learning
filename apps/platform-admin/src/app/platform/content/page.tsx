import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { SimpleConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.ContentManage]);
  return (
    <SimpleConsole
      title="Global content administration"
      subtitle="Platform-wide content library, review, and publishing."
    />
  );
}
