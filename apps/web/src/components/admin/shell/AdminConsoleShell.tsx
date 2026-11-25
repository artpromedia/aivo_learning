import * as React from "react";
import type { User } from "@/lib/contracts/types";
import { SkipLink } from "@/components/shell/Topbar";
import { AdminSectionStateProvider } from "@/components/admin/ui/AdminSectionState";
import { AdminConsoleTopbar } from "./AdminConsoleTopbar";
import { AdminRailNav } from "./AdminRailNav";

/**
 * The customer-admin console shell (R4): skip link → sticky top bar → grouped
 * rail (full ≥1024, icon rail 834–1023, drawer <834) beside the page. Every
 * page renders inside ONE AdminSectionStateProvider, so the StatStrips and
 * AdminDataGrids on it share a single page-state banner with Retry (F17).
 * The document scrolls — not an inner pane — so zoom, find-in-page and
 * scroll restoration behave natively.
 */
export async function AdminConsoleShell({
  user,
  areaLabel,
  children,
}: {
  user: User;
  areaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div data-aivo-workspace="admin" className="theme-workspace min-h-screen bg-canvas text-ink">
      <SkipLink />
      <AdminConsoleTopbar user={user} areaLabel={areaLabel} />
      <div className="flex">
        <div className="contents" data-aivo-primary-rail>
          <AdminRailNav role={user.role} />
        </div>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-10 pt-4 outline-none min-[834px]:px-6 min-[834px]:pt-5">
          <AdminSectionStateProvider>{children}</AdminSectionStateProvider>
        </main>
      </div>
    </div>
  );
}
