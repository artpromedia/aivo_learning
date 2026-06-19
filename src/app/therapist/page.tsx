import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { ShellPlaceholder } from "@/components/shell/ShellPlaceholder";

export default async function TherapistHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const t = await getTranslations("auth.roles");
  return <ShellPlaceholder user={user} areaLabel={t("therapist")} />;
}
