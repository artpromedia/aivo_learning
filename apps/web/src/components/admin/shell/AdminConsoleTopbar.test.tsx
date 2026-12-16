// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminScopeSwitcher } from "../AdminScopeSwitcher";
import { AdminConsoleTopbar } from "./AdminConsoleTopbar";

const membership = vi.hoisted(() => ({ count: 1 }));
vi.mock("@/lib/api/useResult", () => ({
  useResult: () => ({
    status: "success",
    data: [
      { tenantId: "one", tenantName: "North district", current: true, role: "sped_lead" },
      { tenantId: "two", tenantName: "South district", current: false, role: "sped_lead" },
    ].slice(0, membership.count),
  }),
}));
vi.mock("@/lib/api", () => ({}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("next-intl", () => ({ useTranslations: () => () => "Workspace" }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => null }));
vi.mock("@/lib/auth/roles", () => ({ roleLabelKey: () => "role", roleSettings: () => "/settings" }));
vi.mock("@aivo/admin-contracts", () => ({ selectSchoolForScope: vi.fn() }));
vi.mock("@aivo/identity-display", () => ({ displayNameFor: () => "Account" }));
vi.mock("@/components/auth/SignOutForm", () => ({ SignOutForm: () => null }));
vi.mock("@/components/brand/AivoLogo", () => ({ AivoLogo: () => null }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@/components/shell/AdminJumpPalette", () => ({ AdminJumpPalette: () => null }));
vi.mock("@/components/admin/AdminNotificationsBell", () => ({ AdminNotificationsBell: () => null }));
vi.mock("./AdminNavDrawer", () => ({ AdminNavDrawer: () => null }));
vi.mock("./AdminAccountAvatar", () => ({ AdminAccountAvatar: () => null }));

afterEach(cleanup);

async function topbar(count: number) {
  membership.count = count;
  render(await AdminConsoleTopbar({
    user: { id: "admin", role: "sped_lead", name: "Account", email: "", initials: "A", locale: "en" },
    areaLabel: "SPED Lead",
  }));
}

describe("workspace controls in the customer-admin top bar", () => {
  it("keeps the full area title and no switcher for a single membership", async () => {
    await topbar(1);
    expect(screen.getByTitle("SPED Lead").classList.contains("truncate")).toBe(true);
    expect(screen.queryByRole("button", { name: "Workspace" })).toBeNull();
    expect(screen.getByRole("button", { name: "auth.shell.signedInAs" })).toBeTruthy();
  });

  it("makes room for a named compact control and anchors its list to the header on phones", async () => {
    await topbar(2);
    const trigger = screen.getByRole("button", { name: "Workspace" });
    expect(trigger.closest("[data-topbar-scope]")).not.toBeNull();
    expect(screen.getByTitle("SPED Lead").className).toContain("max-[375px]:group-has-[[data-topbar-scope]]/topbar:hidden");
    expect(trigger.classList.contains("max-md:size-12")).toBe(true);
    expect(screen.getByText("North district").classList.contains("max-md:hidden")).toBe(true);
    fireEvent.click(trigger);
    const menu = screen.getByRole("listbox", { name: "Workspace" });
    expect(menu.classList.contains("max-md:top-full")).toBe(true);
    expect(menu.classList.contains("max-md:end-3")).toBe(true);
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.getByRole("option", { selected: true }).textContent).toContain("North district");
  });

  it("leaves other callers with the full workspace label and their existing alignment", () => {
    membership.count = 2;
    render(<AdminScopeSwitcher />);
    const trigger = screen.getByRole("button", { name: "Workspace" });
    expect(trigger.closest("[data-topbar-scope]")).toBeNull();
    expect(screen.getByText("North district").className).toBe("truncate");
    fireEvent.click(trigger);
    expect(screen.getByRole("listbox").classList.contains("end-0")).toBe(true);
  });
});
