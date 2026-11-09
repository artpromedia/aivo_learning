import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { readLegacyNotice } from "@/lib/auth/legacy-notice";
import { AuthAside } from "@/components/auth/AuthShell";
import { InnerAuthShell as AuthShell } from "@/components/auth/InnerAuthShell";
import { SigninForm } from "@/components/auth/SigninForm";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { LegacyDoorNotice } from "@/components/auth/clerk/LegacyDoorNotice";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * /signin/legacy — the identity-svc password form's home while the Clerk
 * rollout owns /signin (deterministic dual rule, ADR 0022 Phase 6). Serves
 * tenants still on AUTH_PROVIDER='legacy'|'dual' password auth and the
 * tenant_legacy_only interstitial's hand-off. Under a pure legacy deployment
 * the canonical address is /signin, so this page redirects there.
 *
 * WS-5: failures from the legacy action return HERE (the form reads ?error=
 * from this page's own URL), and ?notice=clerk_required renders the
 * "right password, wrong door" screen — credential acknowledged as valid,
 * the authorized door one tap away, the org name from the sealed notice
 * cookie (never a URL param), the raw email never in any URL.
 */
export default async function LegacySigninPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; error?: string; notice?: string }>;
}) {
  if (!clerkWebEnabled()) redirect("/signin");

  const { returnTo, notice } = await searchParams;
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : undefined;

  const user = await getCurrentUser();
  if (user) redirect(safeReturnTo ?? roleHome(user.role));

  if (notice === "clerk_required") {
    // Typed clerk_required transition: password verified, no legacy session
    // issued; direct to the Clerk door with context preserved in the signed
    // auth-state cookie (captured by the middleware on /signin/* entry).
    const sealed = await readLegacyNotice();
    return (
      <AuthScreenShell>
        <LegacyDoorNotice org={sealed?.org ?? null} />
      </AuthScreenShell>
    );
  }

  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell
      aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}
    >
      <div className="mb-5 flex justify-center">
        <AivoLogo className="h-[46px] w-auto" />
      </div>
      <SigninForm returnTo={safeReturnTo} door="legacy" />
    </AuthShell>
  );
}
