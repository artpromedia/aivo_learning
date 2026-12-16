import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { accessStatusLabels, AccessStatus, statusAction, statusLink } from "@/components/auth/AccessStatus";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { getCurrentUser } from "@/lib/auth/session";
import { roleDeniedAreaKey, roleHome, roleHomeAdmitsRole } from "@/lib/auth/roles";
import { readRoleNotSetUpNotice } from "@/lib/auth/role-not-setup-notice";
import { RoleDenied, type RoleDeniedProps } from "@/components/shell/RoleDenied";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

async function SetupStatus({ user }: RoleDeniedProps) {
  const role = user?.role;
  const [t, text] = await Promise.all([getTranslations(), accessStatusLabels()]);
  const body = role
    ? t("auth.denied.notSetUpBody", { area: t(roleDeniedAreaKey(role)) })
    : text.ask;
  return (
    <AccessStatus embedded kind="setup" title={text.setup} body={body} testId="workspace-not-set-up">
      {role ? (
        <SignOutForm>
          <button type="submit" className={statusAction}>{t("auth.shell.signOut")}</button>
        </SignOutForm>
      ) : (
        <a href="/signin" className={statusAction}>{t("auth.denied.backToSignIn")}</a>
      )}
      <a href="mailto:support@aivolearning.com" className={statusLink}>{t("auth.denied.helpContact")}</a>
    </AccessStatus>
  );
}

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
    const Denied = oneProductAccessEnabled() ? SetupStatus : RoleDenied;
    return <Denied rawRole={notice.rawRole} />;
  }
  const user = await getCurrentUser();
  if (user) {
    if (roleHomeAdmitsRole(user.role)) {
      redirect(roleHome(user.role));
    }
    const Denied = oneProductAccessEnabled() ? SetupStatus : RoleDenied;
    return <Denied user={user} />;
  }
  redirect("/signin");
}
