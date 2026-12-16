import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome, roleHomeAdmitsRole } from "@/lib/auth/roles";
import { readRoleNotSetUpNotice } from "@/lib/auth/role-not-setup-notice";
import { RoleDenied } from "@/components/shell/RoleDenied";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Translated workspace-not-set-up page (D15 Phase 0 S1 / ED-1, ED-2).
 * Reached by credential-verified accounts whose provisionable role is not yet
 * enabled in a web workspace (e.g. INTERVENER, SCHOOL_NURSE), or by signed-in
 * support roles whose roleHome does not admit them.
 */
export default async function WorkspaceNotSetUpPage() {
  // A fresh notice means a sign-in was refused in this browser within the
  // last five minutes. Show it first, even when an earlier session is still
  // in the cookie: the person who just tried must not be sent on to the
  // earlier account's home (PR 607 review).
  const notice = await readRoleNotSetUpNotice();
  if (notice) {
    return <RoleDenied rawRole={notice.rawRole} />;
  }
  const user = await getCurrentUser();
  if (user) {
    if (roleHomeAdmitsRole(user.role)) {
      redirect(roleHome(user.role));
    }
    return <RoleDenied user={user} />;
  }
  redirect("/signin");
}
