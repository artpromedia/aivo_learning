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
  // Clerk rollout (ADR 0022 Phase 6): password recovery is replaced by the
  // unified start's code flows. Legacy mode keeps this page fully working.
  if (accessEntryEnabled()) redirect("/signin?adult=1&recovery=1");
  if (authProviderMode() !== "legacy") redirect("/signin");
  const { token } = await searchParams;
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <ResetPasswordView token={token ?? null} />
    </AuthShell>
  );
}
