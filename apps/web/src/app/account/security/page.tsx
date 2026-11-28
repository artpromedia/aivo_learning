import { accessEntryEnabled } from "@/lib/auth/access-entry";
import styles from "@/components/auth/InnerAuthShell.module.css";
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
    <main className={`${styles.surface} auth-stage min-h-screen px-4 py-10 sm:py-16`}>
      <div className="mx-auto w-full max-w-3xl rounded-panel border border-default bg-card p-6 sm:p-9">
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
      </div>
    </main>
  );
}
