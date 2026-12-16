import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { AccessFrame } from "@/components/auth/AccessFrame";
import { getTranslations } from "next-intl/server";
import { AuthAside } from "@/components/auth/AuthShell";
import { InnerAuthShell as AuthShell } from "@/components/auth/InnerAuthShell";
import { VerifyEmailView } from "@/components/auth/VerifyEmailView";

// The /verify-email page hosts a client component that POSTs the email token
// to identity-svc /api/auth/verify-email (via the BFF proxy) — the link in
// the emailed verification message lands here.
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string; returnTo?: string }>;
}) {
  const { token, email, returnTo } = await searchParams;
  const safeReturnTo = returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : null;
  const oneProduct = oneProductAccessEnabled();
  const view = <VerifyEmailView oneProduct={oneProduct} token={token ?? null} email={email ?? null} returnTo={safeReturnTo} />;
  if (oneProduct) return <AccessFrame>{view}</AccessFrame>;
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      {view}
    </AuthShell>
  );
}
