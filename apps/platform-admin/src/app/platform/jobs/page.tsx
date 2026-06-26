import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { JobsConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.JobsManage]);
  return <JobsConsole />;
}
