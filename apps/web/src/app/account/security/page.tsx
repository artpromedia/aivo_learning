import { accessEntryEnabled } from "@/lib/auth/access-entry";
import styles from "@/components/auth/InnerAuthShell.module.css";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isAdminRole, roleSettings } from "@/lib/auth/roles";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { SecurityCenter } from "@/components/auth/clerk/SecurityCenter";

/**
 * I — security center. Clerk-backed adults manage their sign-in methods here
 * (via the live Clerk user object); legacy sessions keep their role-settings
 * surface, and signed-out visitors bounce through sign-in and return.
 */
export default async function AccountSecurityPage({searchParams}: {searchParams: Promise<{setup?: string}>}) {
  if (!clerkWebEnabled()) redirect("/signin");
  const session = await getSession();
  if (!session) redirect(`/signin?returnTo=${encodeURIComponent("/account/security")}`);
  if (session.role === "learner") redirect("/learner");
  if (session.provider !== "clerk") redirect(roleSettings(session.role));

  return (
    <main className={`${styles.surface} auth-stage min-h-screen px-4 py-10 sm:py-16`}>
      <div className="mx-auto w-full max-w-3xl rounded-panel border border-default bg-card p-6 sm:p-9">
        <SecurityCenter accessV2={accessEntryEnabled()} privileged={isAdminRole(session.role)} setupPassword={(await searchParams)?.setup === "password"} />
      </div>
    </main>
  );
}
