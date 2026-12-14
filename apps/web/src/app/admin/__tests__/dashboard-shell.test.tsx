// @vitest-environment jsdom
import { type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { ConsoleNav } from "@/components/admin/v3/shell/ConsoleNav";
import { orgSections } from "@/components/admin/v2/sections";
import en from "../../../../messages/en.json";
import ar from "../../../../messages/ar.json";
import AdminLayout from "../layout";
import SponsorPage from "../sponsor/page";

const state = vi.hoisted(() => ({
  enabled: vi.fn(async () => true),
  guard: vi.fn(),
  context: vi.fn(),
  session: vi.fn(),
  locale: "en",
  path: "/admin",
  query: "",
}));

vi.mock("@/lib/admin/admin-dashboards-v3", () => ({ adminDashboardsV3Enabled: state.enabled }));
vi.mock("@/lib/admin/org-admin-v2", () => ({ orgAdminContext: state.context }));
vi.mock("@/lib/auth/session", () => ({ requireRole: state.guard, getSession: state.session }));
vi.mock("next/navigation", () => ({
  usePathname: () => state.path,
  useSelectedLayoutSegment: () => state.path.split("/")[2] ?? null,
  useSearchParams: () => new URLSearchParams(state.query),
  useRouter: () => ({ push: vi.fn() }),
  redirect: (href: string) => { throw new Error(href); },
}));
vi.mock("next-intl/server", () => ({
  getLocale: () => state.locale,
  getTranslations: (scope?: string) => (key: string) => [scope, key].filter(Boolean).join("."),
}));
vi.mock("@/components/admin/v2/shell/OrgShell", () => ({
  OrgShell: ({ children }: { children: ReactNode }) => <div data-testid="org">{children}</div>,
  campusOptions: () => ({
    campuses: [{ id: "north", name: "North school" }, { id: "south", name: "South school" }],
    allowed: ["north", "south"],
    primary: "north",
  }),
}));
vi.mock("@/components/admin/shell/AdminConsoleShell", () => ({
  AdminConsoleShell: ({ children }: { children: ReactNode }) => <div data-testid="classic">{children}</div>,
}));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <p>Denied</p> }));
vi.mock("@/components/shell/Topbar", () => ({ SkipLink: () => <a href="#main">Skip</a> }));
vi.mock("@/components/admin/ImpersonationBanner", () => ({ ImpersonationBanner: () => <p>Impersonation</p> }));
vi.mock("@/components/admin/SponsorDashboard", () => ({ SponsorDashboard: () => <p>Dashboard</p> }));
vi.mock("@/components/admin/ui/AdminSectionState", () => ({
  AdminSectionStateProvider: ({ children }: { children: ReactNode }) => <div data-testid="state">{children}</div>,
}));
vi.mock("@/components/admin/AdminScopeSwitcher", () => ({ AdminScopeSwitcher: () => null }));
vi.mock("@/components/admin/AdminAccountMenu", () => ({ AdminAccountMenu: () => null }));
vi.mock("@/components/admin/AdminNotificationsBell", () => ({ AdminNotificationsBell: () => null }));
vi.mock("@/components/auth/SignOutForm", () => ({ SignOutForm: () => null }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@/lib/api", () => ({}));
vi.mock("@/lib/api/school-learners", () => ({ EMPTY_LEARNER_QUERY: {} }));

function role(role: string, allowed = true) {
  state.guard.mockResolvedValue({ user: { role, name: "Test", id: "actor", tenantId: "tenant" }, allowed });
  state.context.mockResolvedValue({ session: { role }, identity: { name: "Sample organization" } });
  state.session.mockResolvedValue({ role, tenantId: "tenant" });
}

function shellMessages(locale: string) {
  const { admin, brand, common, nav } = locale === "ar" ? ar : en;
  const { consoleShell, jump, roles, scope } = admin;
  return {
    admin: { consoleShell, jump, nav: admin.nav, roles, scope },
    brand,
    common: { actions: common.actions },
    nav,
  };
}

async function show(children: ReactNode = <p>Current page</p>) {
  return render(
    <NextIntlClientProvider locale={state.locale} messages={shellMessages(state.locale)} timeZone="UTC">
      {await AdminLayout({ children })}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  state.enabled.mockResolvedValue(true);
  role("district_admin");
  state.path = "/admin";
  state.query = "";
  state.locale = "en";
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("admin layout boundary", () => {
  it("checks the customer role before reading context or the rollout flag", async () => {
    role("platform_admin", false);
    await show();
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(state.context).not.toHaveBeenCalled();
    expect(state.enabled).not.toHaveBeenCalled();
  });

  it.each([
    { session: null, to: "/signin" },
    { session: { role: "district_admin" }, to: "/admin" },
    { session: { role: "school_admin", tenantId: "tenant" }, to: "/admin" },
  ])("runs the sponsor page guard before checking the flag ($to)", async ({ session, to }) => {
    state.session.mockResolvedValue(session);
    await expect(SponsorPage()).rejects.toThrow(to);
    expect(state.enabled).not.toHaveBeenCalled();
  });

  it("does not use an organization verified for a different role", async () => {
    state.context.mockResolvedValue({ session: { role: "school_admin" }, identity: { name: "Other" } });
    await show();
    expect(screen.getByTestId("classic")).toBeTruthy();
    expect(state.enabled).not.toHaveBeenCalled();
    expect(screen.queryByText("Other")).toBeNull();
  });

  it.each([true, false])("preserves both original shells with rollout off, org %s", async (org) => {
    state.enabled.mockResolvedValue(false);
    state.path = "/admin/sponsor";
    if (!org) state.context.mockResolvedValue(null);
    await show(await SponsorPage());
    const wrapper = within(screen.getByTestId(org ? "org" : "classic"));
    expect(wrapper.getByText("Impersonation")).toBeTruthy();
    expect(within(wrapper.getByRole("main")).getByText("Dashboard")).toBeTruthy();
  });

  it("keeps the original fallback when there is no verified org and the path merely resembles sponsor", async () => {
    state.path = "/admin/sponsorship";
    state.context.mockResolvedValue(null);
    await show();
    expect(screen.getByTestId("classic")).toBeTruthy();
  });

  it("renders one provider, one main, a skip target and the current district destination", async () => {
    state.path = "/admin/district/learners/provision";
    await show();
    expect(screen.getByRole("main").id).toBe("main");
    expect(within(screen.getByTestId("state")).getByText("Impersonation")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Skip" }).getAttribute("href")).toBe("#main");
    expect(screen.getByRole("link", { current: "page" }).getAttribute("href")).toBe(state.path);
    expect(screen.getByText("Sample organization")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Search or jump/ }).getAttribute("aria-keyshortcuts")).toBe("Control+K Meta+K");
    expect(screen.getByRole("img", { name: en.brand.logoAlt })).toBeTruthy();
  });

  it("uses only existing sponsor pages in navigation and command search", async () => {
    state.path = "/admin/sponsor";
    state.context.mockResolvedValue(null);
    await show(await SponsorPage());
    const scope = within(screen.getByRole("navigation"));
    expect(scope.getAllByRole("link").map(a => a.getAttribute("href"))).toEqual([
      "/admin/sponsor", "/admin/sponsor/facilitators",
    ]);
    expect(within(screen.getByRole("main")).getByText("Dashboard")).toBeTruthy();
    const user = userEvent.setup();
    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("combobox")).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.queryByText("District settings")).toBeNull();
  });

  it("restores the sponsor-specific menu on the nested facilitators route", async () => {
    state.path = "/admin/sponsor/facilitators";
    state.locale = "ar";
    await show();
    const current = screen.getByRole("link", { current: "page" });
    expect(current.getAttribute("href")).toBe(state.path);
    expect(current.textContent).toContain(ar.admin.nav.facilitators);
    expect(screen.queryByRole("link", { name: ar.admin.nav.schools })).toBeNull();
  });

  it("selects navigation by path only, leaving facilitator admission to the page", async () => {
    role("school_admin");
    state.path = "/admin/sponsor/facilitators";
    await show(<p>Denied</p>);
    expect(screen.getByRole("link", { current: "page" }).getAttribute("href")).toBe(state.path);
    expect(within(screen.getByRole("main")).getByText("Denied")).toBeTruthy();
  });

  it("keeps the school preference and period in both navigation presentations", async () => {
    role("school_admin");
    state.path = "/admin/school/classes";
    state.query = "school=south&period=30d";
    await show();
    const target = state.path + "?" + state.query;
    expect(screen.getByRole("link", { current: "page" }).getAttribute("href")).toBe(target);
    await userEvent.setup().click(screen.getByRole("button", { name: en.admin.consoleShell.menu }));
    const drawer = within(await screen.findByRole("dialog", { name: en.admin.consoleShell.drawerTitle }));
    expect(drawer.getByRole("link", { current: "page" }).getAttribute("href")).toBe(target);
  });

  it("keeps the denied campus in links and principal destinations out of a special education lead's menu", async () => {
    role("sped_lead");
    state.path = "/admin/school/sped";
    state.query = "school=unknown";
    await show();
    const nav = within(screen.getByRole("navigation"));
    expect(nav.getByRole("link", { current: "page" }).getAttribute("href")).toBe(state.path + "?" + state.query);
    expect(nav.queryByRole("link", { name: "School staff" })).toBeNull();
    expect(nav.queryByRole("link", { name: "Facilitators" })).toBeNull();
    expect(screen.getByText("Not permitted")).toBeTruthy();
  });

  it("renders pins from known destinations only and keeps campus IDs out of the pin callback", async () => {
    const toggle = vi.fn();
    const path = "/admin/school/sped";
    const hrefs = [path, path, "/admin/school/staff", path + "?school=unknown", "/admin/sponsor"];
    render(
      <NextIntlClientProvider locale="en" messages={shellMessages("en")} timeZone="UTC">
        <ConsoleNav groups={orgSections("sped_lead", "en")} label="School" path={path}
          hrefFor={href => href + "?school=north"} pins={{ hrefs, toggle }} />
      </NextIntlClientProvider>,
    );
    const pinned = within(screen.getByRole("group", { name: en.admin.consoleShell.pinned }));
    expect(pinned.getByRole("link").getAttribute("href")).toBe(path + "?school=north");
    expect(screen.getByRole("link", { current: "page" }).getAttribute("href")).toBe(path + "?school=north");
    await userEvent.setup().click(pinned.getByRole("button", { name: "Unpin Special education overview" }));
    expect(toggle).toHaveBeenCalledWith(path);
  });
});
