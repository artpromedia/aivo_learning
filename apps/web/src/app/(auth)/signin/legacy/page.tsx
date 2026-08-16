import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { SigninForm } from "@/components/auth/SigninForm";

/**
 * /signin/legacy — the identity-svc password form's home while the Clerk
 * rollout owns /signin (deterministic dual rule, ADR 0022 Phase 6). Serves
 * tenants still on AUTH_PROVIDER='legacy'|'dual' password auth and the
 * tenant_legacy_only interstitial's hand-off. Under a pure legacy deployment
 * the canonical address is /signin, so this page redirects there.
 */
export default async function LegacySigninPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  if (!clerkWebEnabled()) redirect("/signin");

  const { returnTo } = await searchParams;
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : undefined;

  const user = await getCurrentUser();
  if (user) redirect(safeReturnTo ?? roleHome(user.role));

  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell
      aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}
    >
      <div className="mb-5 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>
      <SigninForm returnTo={safeReturnTo} />
    </AuthShell>
  );
}
