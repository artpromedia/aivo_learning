// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CustomerAdminDashboardViewModel } from "@/lib/admin-dashboard/types";
import { AdminHomePrimaryAction } from "../AdminHomePrimaryAction";
import { AdminDashboardQuickActions } from "../AdminDashboardQuickActions";
import { selectAdminPrimaryAction } from "@/lib/admin-dashboard/primary-action";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

function action(id: string, href: string) {
  return { id, href, label: { key: `admin.action.${id}` } };
}

const scenarios = [
  { role: "district_admin", state: "loaded", id: "invite-administrator", href: "/admin/district/admins" },
  { role: "district_admin", state: "unavailable", id: "invite-administrator", href: "/admin/district/admins" },
  { role: "school_admin", state: "loaded", id: "import-roster", href: "/admin/school/roster/import" },
  { role: "school_admin", state: "unavailable", id: "import-roster", href: "/admin/school/roster/import" },
] as const;

describe("admin dashboard primary-action deduplication", () => {
  it.each(scenarios)("renders one primary and no duplicate header action for $role ($state)", async (scenario) => {
    const vm = {
      attention: [],
      quickActions: [action(scenario.id, scenario.href), action("other", "/admin/other")],
    } as unknown as CustomerAdminDashboardViewModel;
    const primaryAction = selectAdminPrimaryAction(vm);
    const [primaryMarkup, headerMarkup] = await Promise.all([
      AdminHomePrimaryAction({ action: primaryAction }),
      AdminDashboardQuickActions({ vm }),
    ]);
    const markup = renderToStaticMarkup(
      <>
        {primaryMarkup}
        {headerMarkup}
      </>,
    );
    const container = document.createElement("div");
    container.innerHTML = markup;

    expect(container.querySelectorAll("[data-primary-action]")).toHaveLength(1);
    expect(container.querySelectorAll(`a[href="${scenario.href}"]`)).toHaveLength(1);
    expect(container.querySelectorAll('a[href="/admin/other"]')).toHaveLength(1);
  });
});
