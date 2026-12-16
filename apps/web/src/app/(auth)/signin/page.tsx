import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { AccessEntry } from "@/components/auth/clerk/AccessEntry";
import { readCookieIds, resolveDeviceProfiles } from "@/server/auth/device-learner-profiles";
import { getDb } from "@/server/db/client";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { knownDistrictReturn } from "@/lib/auth/district-invite-link";
import { DistrictSigninForm } from "@/components/auth/DistrictSigninForm";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { clerkWebEnabled, serverAuthCapabilities } from "@/lib/auth/provider-mode";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { AuthAdultLearnerToggle } from "@/components/auth/AuthAdultLearnerToggle";
import { SigninForm } from "@/components/auth/SigninForm";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { UnifiedStart } from "@/components/auth/clerk/UnifiedStart";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * /signin — deterministic dual rule (ADR 0022 Phase 6): with the Clerk
 * rollout ON this serves the NEW unified start (no role picker; providers /
 * email / phone / password / SSO / learner); the legacy password form moves
 * to /signin/legacy. With the rollout OFF the page renders the legacy form
 * exactly as before. Entry query context (returnTo/plan/invite/org/locale) is
 * captured into the signed aivo_auth_state cookie by the middleware.
 */
export default async function SigninPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; plan?: string; invite?: string; error?: string; role?: string; intent?: string; adult?: string; recovery?: string; reason?: string }>;
}) {
  const { returnTo, invite, intent, adult, recovery, plan, error, role, reason } = await searchParams;
  // Only honour same-site absolute paths (no open redirects).
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : undefined;

  const user = await getCurrentUser();
  if (user) {
    // Already signed in: an invite context resumes the invitation; otherwise
    // continue to the validated returnTo or the role home.
    redirect(invite ? `/invite/${encodeURIComponent(invite)}` : (safeReturnTo ?? roleHome(user.role)));
  }

  if (accessEntryEnabled()) {
    if (invite) redirect(`/invite/${encodeURIComponent(invite)}`);
    const isFamily = intent === "signup";
    if (!isFamily && !adult && !recovery && !returnTo && !plan && !error && !role && !reason && (await readCookieIds()).length) {
      const { profiles } = await resolveDeviceProfiles(await getDb());
      if (profiles.length) redirect("/signin/learner");
    }
    const oneProduct = oneProductAccessEnabled();
    return (
      <AuthScreenShell oneProduct={oneProduct}>
        <AccessEntry
          oneProduct={oneProduct}
          family={isFamily}
          plan={plan}
          initialRecovery={recovery === "1"}
          sessionExpired={reason === "expired"}
          capabilities={serverAuthCapabilities()}
        />
      </AuthScreenShell>
    );
  }
  if (!clerkWebEnabled() && safeReturnTo && knownDistrictReturn(safeReturnTo)) {
    const t = await getTranslations("auth.district");
    return <AuthShell aside={<AuthAside heading={t("panelHeading")} body={t("panelBody")} />}>
      <DistrictSigninForm returnTo={safeReturnTo} />
    </AuthShell>;
  }
  if (!clerkWebEnabled()) {
    const t = await getTranslations("auth.adultPanel");
    return (
      <AuthShell
        aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}
      >
        <div className="mb-5 flex justify-center">
          <AivoLogo className="h-[46px] w-auto" />
        </div>
        <AuthAdultLearnerToggle active="adult" />
        <SigninForm returnTo={safeReturnTo} />
      </AuthShell>
    );
  }

  return (
    <AuthScreenShell>
      {/* The ONE server-side capability read (spec/03): both start screens
          consume the same semantic contract, so uncertified means absent. */}
      <UnifiedStart capabilities={serverAuthCapabilities()} />
    </AuthScreenShell>
  );
}
