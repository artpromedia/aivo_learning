import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { authProviderMode } from "@/lib/auth/provider-mode";
import { AuthAside } from "@/components/auth/AuthShell";
import { InnerAuthShell as AuthShell } from "@/components/auth/InnerAuthShell";
import { ResetPasswordView } from "@/components/auth/ResetPasswordView";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const trimmedToken = token?.trim() ?? "";
  // AU-3: Preserve identity-svc password reset links (?token=...) even in dual
  // mode; only redirect bare /reset-password hits to Clerk V2 recovery.
  if (!trimmedToken) {
    if (accessEntryEnabled()) redirect("/signin?adult=1&recovery=1");
    if (authProviderMode() !== "legacy") redirect("/signin");
  }
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <ResetPasswordView token={trimmedToken || null} />
    </AuthShell>
  );
}
