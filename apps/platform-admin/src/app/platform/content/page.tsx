import { requirePlatform } from "@/lib/auth/session";
import { Permission } from "@aivo/security/permissions";
import { ContentConsole } from "@/components/consoles";

export default async function Page() {
  await requirePlatform([Permission.ContentManage]);
  return <ContentConsole />;
}
