import { adminDashboardsV3Enabled } from "@/lib/admin/admin-dashboards-v3";
import { renderConsoleFrame } from "@/components/admin/v3/shell/renderConsoleFrame";
import { orgAdminContext } from "@/lib/admin/org-admin-v2";
import { OrgShell } from "@/components/admin/v2/shell/OrgShell";
import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { AdminConsoleShell } from "@/components/admin/shell/AdminConsoleShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { ImpersonationBanner } from "@/components/admin/ImpersonationBanner";
import { ADMIN_ROLES } from "@/lib/admin/access";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Platform Admin is intentionally ABSENT: this customer-facing app serves only
  // organization administrators. A platform role is rejected here as an ordinary
  // customer (§9) — platform operators use the isolated control plane at
  // admin.aivolearning.com, which has its own login, session, and RBAC.
  const { user, allowed } = await requireRole([...ADMIN_ROLES]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.admin");
  // SPED leads see a distinct workspace label so the shell never mis-labels them
  // as a principal — section 2.4 of the admin-review plan.
  const areaLabel = user.role === "sped_lead" ? t("spedBadge") : t("badge");
  const context = await orgAdminContext();
  const verified = context && context.session.role === user.role ? context : null;
  // The sponsor console shares district_admin. Select its navigation by the
  // layout's active child segment, never by a new role or tenant heuristic.
  if ((verified || !context) && await adminDashboardsV3Enabled()) {
    return renderConsoleFrame({
      user,
      orgName: verified?.identity.name,
      fallback: !verified ? (
        <AdminConsoleShell user={user} areaLabel={areaLabel}>
          <ImpersonationBanner />
          {children}
        </AdminConsoleShell>
      ) : null,
      children: <><ImpersonationBanner />{children}</>,
    });
  }
  if (verified) {
    return (
      <OrgShell user={user} areaLabel={areaLabel} orgName={verified.identity.name}>
        <ImpersonationBanner />
        {children}
      </OrgShell>
    );
  }
  return (
    <AdminConsoleShell user={user} areaLabel={areaLabel}>
      <ImpersonationBanner />
      {children}
    </AdminConsoleShell>
  );
}
