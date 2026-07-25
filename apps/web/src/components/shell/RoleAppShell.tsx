import * as React from "react";
import type { User } from "@/lib/contracts/types";
import { ResponsiveNavigation, CONTENT_BOTTOM_PADDING } from "./ResponsiveNavigation";
import { SkipLink, Topbar } from "./Topbar";
import { Sidebar } from "./Sidebar";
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
 * The four product roles navigate through `ResponsiveNavigation`, which renders
 * a sidebar, a tablet rail or a labeled bottom tab bar depending on the
 * viewport — previously the sidebar simply disappeared below 1024px and left
 * these roles with no navigation at all. Admin keeps the flat sidebar: its
 * consoles are a separate surface with their own role-splitting rules and no
 * mobile counterpart.
 */
export async function RoleAppShell({ navGroup, user, areaLabel, children }: RoleAppShellProps) {
  const registryDriven = isRegistryRole(navGroup);

  return (
    <div className="theme-warm flex min-h-screen bg-canvas">
      <SkipLink />
      {registryDriven ? (
        <ResponsiveNavigation
          role={navGroup}
          user={{ name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl }}
        />
      ) : (
        <Sidebar navGroup={navGroup} role={user.role} />
      )}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <Topbar user={user} areaLabel={areaLabel} />
        <main id="main" className={`flex-1 px-4 py-6 sm:px-6 sm:py-8 ${registryDriven ? CONTENT_BOTTOM_PADDING : ""}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
