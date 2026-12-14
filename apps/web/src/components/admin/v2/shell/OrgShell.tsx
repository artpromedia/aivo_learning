import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { LogOut, Settings2 } from "lucide-react";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { displayNameFor } from "@aivo/identity-display";
import { readService } from "@/lib/admin-dashboard/sources/server";
import { roleSettings } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import type { User } from "@/lib/contracts/types";
import { SkipLink } from "@/components/shell/Topbar";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { AdminAccountAvatar } from "@/components/admin/shell/AdminAccountAvatar";
import { AdminSectionStateProvider } from "@/components/admin/ui/AdminSectionState";
import { orgSections } from "../sections";
import { OrgChrome } from "./OrgChrome";
import type { Campus } from "./navigation";
import labels from "./labels.json";
import styles from "./shell.module.css";

interface Assignments {
  assignments?: Array<{ schoolId: string; schoolName?: string | null }>;
}

// Never serialize a session, a token or another tenant's assignments. The
// assignment service contributes display names only. The canonical scope
// resolver and the downstream services decide which campus can be used.
export async function campusOptions(user: User) {
  const campuses: Campus[] = [];
  const empty = { campuses, primary: null, allowed: [] as string[] };
  if (user.role !== "school_admin" && user.role !== "sped_lead") return empty;
  const session = await getSession();
  if (!session?.tenantId || session.role !== user.role || session.userId !== user.id) return empty;
  const selection = selectSchoolForScope({
    tenantId: session.tenantId,
    availableSchoolIds: session.availableSchoolIds,
    primarySchoolId: session.schoolId,
    allowLegacyTenantAlias: true,
  });
  const primary = selection.ok ? selection.schoolId : null;
  const allowed = [...new Set((session.availableSchoolIds ?? []).filter(Boolean))];
  const response = await readService<Assignments>("identity", "/api/school/assignments", session);
  if (response.kind === "ok" && Array.isArray(response.body?.assignments)) {
    const names = new Map<string, string>();
    for (const row of response.body.assignments) {
      if (!row?.schoolId || typeof row.schoolName !== "string" || !row.schoolName.trim()) continue;
      if (allowed.includes(row.schoolId) || primary === row.schoolId) names.set(row.schoolId, row.schoolName.trim());
    }
    names.forEach((name, id) => campuses.push({ id, name }));
  }
  return { campuses, primary, allowed };
}

export async function OrgShell({ user, areaLabel, orgName, children }: {
  user: User;
  areaLabel: string;
  orgName?: string | null;
  children: ReactNode;
}) {
  const [t, locale, scope] = await Promise.all([getTranslations(), getLocale(), campusOptions(user)]);
  const words = labels[locale.split("-")[0] as keyof typeof labels] ?? labels.en;
  const name = displayNameFor({
    name: user.name.trim() === "?" ? null : user.name,
    email: user.email,
    userId: user.id,
  }) ?? t("auth.shell.displayNameFallback");

  return (
    <div data-aivo-workspace="admin" data-org-admin-v2="" className={`theme-workspace ${styles.shell}`}>
      <SkipLink />
      <OrgChrome
        {...scope}
        role={user.role}
        roleLabel={t(`admin.roles.${user.role}`)}
        orgName={orgName || t("admin.scope.organizationUnavailable")}
        areaLabel={areaLabel}
        name={name}
        words={words}
        sections={orgSections(user.role, locale)}
        avatar={<AdminAccountAvatar user={user} />}
        account={
          <>
            <p dir="auto" className={styles.email}>{user.email}</p>
            <a className={styles.link} href={roleSettings(user.role)}>
              <Settings2 size={18} aria-hidden />{t("common.actions.manage")}
            </a>
            <SignOutForm>
              <button type="submit" className={styles.link}><LogOut size={18} aria-hidden />{t("auth.shell.signOut")}</button>
            </SignOutForm>
            <div className={styles.language}><LanguageSwitcher panel="fitHost" /></div>
          </>
        }
      />
      <div className={styles.frame}>
        <main id="main" tabIndex={-1} className={styles.main}>
          <AdminSectionStateProvider>{children}</AdminSectionStateProvider>
        </main>
      </div>
    </div>
  );
}
