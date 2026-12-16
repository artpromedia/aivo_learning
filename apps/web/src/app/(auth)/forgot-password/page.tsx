import Link from "next/link";
import { AccessFrame } from "@/components/auth/AccessFrame";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { authProviderMode } from "@/lib/auth/provider-mode";
import { AuthAside } from "@/components/auth/AuthShell";
import { InnerAuthShell as AuthShell } from "@/components/auth/InnerAuthShell";
import { ForgotForm } from "@/components/auth/ForgotForm";

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams?: Promise<{ credential?: string }>;
}) {
  const resolved = searchParams ? await searchParams : {};
  const isIdentityCredential = resolved.credential === "identity";
  // AU-3: One recovery path per credential. Clerk accounts recover through V2
  // AccessEntry; identity-svc password doors (/signin/district, /signin/legacy)
  // pass ?credential=identity and recover through identity-svc's ForgotForm.
  if (!isIdentityCredential) {
    if (accessEntryEnabled()) redirect("/signin?adult=1&recovery=1");
    if (authProviderMode() !== "legacy") redirect("/signin");
  }
  const t = await getTranslations("auth.adultPanel");
  const oneProduct = oneProductAccessEnabled();
  const form = <ForgotForm oneProduct={oneProduct} />;
  if (oneProduct) {
    return (
      <AccessFrame footer={<Link href="/trust/privacy-child-data">{t("trust")}</Link>}>
        {form}
      </AccessFrame>
    );
  }
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      {form}
    </AuthShell>
  );
}
