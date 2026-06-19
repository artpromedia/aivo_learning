import { getTranslations } from "next-intl/server";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { ForgotForm } from "@/components/auth/ForgotForm";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <ForgotForm />
    </AuthShell>
  );
}
