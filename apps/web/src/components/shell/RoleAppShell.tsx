import * as React from "react";
import type { User } from "@/lib/contracts/types";
import { ResponsiveNavigation, CONTENT_BOTTOM_PADDING } from "./ResponsiveNavigation";
import { SkipLink, Topbar } from "./Topbar";
import { AdminResponsiveNav, ADMIN_CONTENT_BOTTOM_PADDING } from "./AdminResponsiveNav";
import { isRegistryRole, type NavGroup } from "./nav-config";

export interface RoleAppShellProps {
  navGroup: NavGroup;
  user: User;
  areaLabel: string;
  children: React.ReactNode;
}

/**
 * Shell for caregiver / teacher / therapist / admin.
 *
 * The four product roles navigate through `ResponsiveNavigation`; the admin
 * group navigates through `AdminResponsiveNav` — its own registry and
 * role-splitting rules, the same never-disappears guarantee. The old admin
 * sidebar was `hidden lg:flex`, which left every administrator below 1024px
 * (school-office tablets, 200% zoom) with no navigation at all (D18).
 */
export async function RoleAppShell({ navGroup, user, areaLabel, children }: RoleAppShellProps) {
  const registryDriven = isRegistryRole(navGroup);

  return (
    <div data-aivo-workspace={navGroup} className="theme-workspace flex min-h-screen bg-canvas text-ink">
      <SkipLink />
      <div className="contents" data-aivo-primary-rail>
        {registryDriven ? (
          <ResponsiveNavigation
            role={navGroup}
            user={{ name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl }}
          />
        ) : (
          <AdminResponsiveNav navGroup={navGroup} role={user.role} orgId={user.tenantId ?? null} />
        )}
      </div>
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <Topbar user={user} areaLabel={areaLabel} />
        <main
          id="main"
          className={`flex-1 px-4 py-6 sm:px-6 sm:py-8 ${registryDriven ? CONTENT_BOTTOM_PADDING : ADMIN_CONTENT_BOTTOM_PADDING}`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
