import { getTranslations } from "next-intl/server";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { ResetPasswordView } from "@/components/auth/ResetPasswordView";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <ResetPasswordView token={token ?? null} />
    </AuthShell>
  );
}
