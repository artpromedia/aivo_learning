import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { AdminSigninForm } from "@/components/auth/AdminSigninForm";

export default async function AdminSigninPage() {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));

  const t = await getTranslations("auth.admin");
  return (
    <AuthShell aside={<AuthAside heading={t("panelHeading")} body={t("panelBody")} />}>
      <AdminSigninForm />
    </AuthShell>
  );
}
