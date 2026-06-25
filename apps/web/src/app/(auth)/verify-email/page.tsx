import { getTranslations } from "next-intl/server";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { VerifyEmailView } from "@/components/auth/VerifyEmailView";

// The /verify-email page hosts a client component that POSTs the email token
// to identity-svc /api/auth/verify-email (via the BFF proxy) — the link in
// the emailed verification message lands here.
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string }>;
}) {
  const { token, email } = await searchParams;
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <VerifyEmailView token={token ?? null} email={email ?? null} />
    </AuthShell>
  );
}
