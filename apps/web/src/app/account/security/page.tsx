import { AccessCard } from "@/components/auth/AccessCard";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { AppShell } from "@/components/shell/AppShell";
import { AccessSkipLink } from "@/components/auth/AccessFrame";
import { AccessStep } from "@/components/auth/AccessStep";
import frame from "@/components/auth/AccessFrame.module.css";
import styles from "./security.module.css";
import { AuthCard } from "@/components/auth/clerk/AuthCard";
import { readCookieIds, readPreviousPairingCandidates } from "@/server/auth/device-learner-profiles";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isAdminRole, roleHome, roleSettings } from "@/lib/auth/roles";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AccessSecurity } from "@/components/auth/clerk/AccessSecurity";
import { SecurityCenter } from "@/components/auth/clerk/SecurityCenter";

/**
 * I — security center. Clerk-backed adults manage their sign-in methods here
 * (via the live Clerk user object); legacy sessions keep their role-settings
 * surface, and signed-out visitors bounce through sign-in and return.
 */
export default async function AccountSecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string }>;
}) {
  if (!clerkWebEnabled()) redirect("/signin");
  const session = await getSession();
  if (!session) redirect(`/signin?returnTo=${encodeURIComponent("/account/security")}`);
  if (session.role === "learner") redirect("/learner");
  if (session.provider !== "clerk") redirect(roleSettings(session.role));

  const v2 = accessEntryEnabled();
  const setupPassword = v2 && (await searchParams)?.setup === "password";
  const needsPairing =
    v2 &&
    session.role === "parent" &&
    (await readCookieIds()).length === 0 &&
    (await readPreviousPairingCandidates()).length > 0;
  const actions = await getTranslations("common.actions");
  const back = (
    <Link href={roleHome(session.role)} className="aivo-access-back mb-4 inline-flex items-center gap-2 underline">
      <ArrowLeft className="size-5 shrink-0 rtl:rotate-180" aria-hidden />
      {actions("backToDashboard")}
    </Link>
  );
  const content = setupPassword ? (
    <AccessSecurity setupPassword />
  ) : (
    <SecurityCenter
      accessV2={v2}
      needsPairing={needsPairing}
      privileged={isAdminRole(session.role)}
      guardian={session.role === "parent"}
    />
  );
  // The shared role shell already owns the main landmark and language menu.
  // Keep the role's established destination, including the operator handoff.
  if (v2 && oneProductAccessEnabled()) {
    return (
      <div className={`theme-workspace ${styles.security}`} data-aivo-workspace={session.role}>
        <AccessSkipLink />
        <AppShell>
          <div id="main-content" tabIndex={-1} className="aivo-access">
            <div className={frame.frame} data-access-frame="adult">
              <AccessCard>
                {back}
                <AccessStep step="security">{content}</AccessStep>
              </AccessCard>
            </div>
          </div>
        </AppShell>
      </div>
    );
  }
  return (
    <div className="aivo-access aivo-access-stage">
      <header className="aivo-access-header">
        <AivoLogo className="h-auto min-w-0" />
        <LanguageSwitcher variant="light" compact="belowSm" />
      </header>
      <main id="main-content" className="aivo-access-content">
        <AuthCard>
          {back}
          {content}
        </AuthCard>
      </main>
    </div>
  );
}
