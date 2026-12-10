import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { AuthCard } from "@/components/auth/clerk/AuthCard";
import { readCookieIds, readPreviousPairingCandidates } from "@/server/auth/device-learner-profiles";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isAdminRole, roleSettings } from "@/lib/auth/roles";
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
  return (
    <div className="aivo-access aivo-access-stage">
      <header className="aivo-access-header">
        <AivoLogo className="h-auto min-w-0" />
        <LanguageSwitcher variant="light" compact="belowSm" />
      </header>
      <main id="main-content" className="aivo-access-content">
        <AuthCard>
          {setupPassword ? (
            <AccessSecurity setupPassword />
          ) : (
            <SecurityCenter
              accessV2={v2}
              needsPairing={needsPairing}
              privileged={isAdminRole(session.role)}
              guardian={session.role === "parent"}
            />
          )}
        </AuthCard>
      </main>
    </div>
  );
}
