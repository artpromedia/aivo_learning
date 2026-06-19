import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { ShellPlaceholder } from "@/components/shell/ShellPlaceholder";

// Step 3 replaces this with the real Parent Home (ParentApp.dc.html).
export default async function ParentHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const t = await getTranslations("auth.roles");
  return <ShellPlaceholder user={user} areaLabel={t("parent")} />;
}
