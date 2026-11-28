import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { authProviderMode } from "@/lib/auth/provider-mode";
import { AuthAside } from "@/components/auth/AuthShell";
import { InnerAuthShell as AuthShell } from "@/components/auth/InnerAuthShell";
import { ForgotForm } from "@/components/auth/ForgotForm";

export default async function ForgotPasswordPage() {
  // Clerk rollout (ADR 0022 Phase 6): recovery lives in the unified start's
  // email/SMS-code flows. Legacy mode keeps this page fully working.
  if (accessEntryEnabled()) redirect("/signin?adult=1&recovery=1");
  if (authProviderMode() !== "legacy") redirect("/signin");
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <ForgotForm />
    </AuthShell>
  );
}
