// @vitest-environment jsdom
import {
  cloneElement, isValidElement, lazy, Suspense, useId, useLayoutEffect, useRef,
  type ComponentProps, type ReactNode,
} from "react";
import { Board } from "@aivo/admin-ui";
import { ConsoleFrame } from "@/components/admin/v3/shell/ConsoleFrame";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { ConsoleNav } from "@/components/admin/v3/shell/ConsoleNav";
import labels from "@/components/admin/v2/shell/labels.json";
import { orgSections, sectionLabel } from "@/components/admin/v2/sections";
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
  OrgShell: ({ children }: { children: ReactNode }) => <div data-testid="org"><main id="main">{children}</main></div>,
  campusOptions: () => ({
    campuses: [{ id: "north", name: "North school" }, { id: "south", name: "South school" }],
    allowed: ["north", "south"],
    primary: "north",
  }),
}));
vi.mock("@/components/admin/shell/AdminConsoleShell", () => ({
  AdminConsoleShell: ({ children }: { children: ReactNode }) => <div data-testid="classic"><main id="main">{children}</main></div>,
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
    { session: { role: "platform_admin", tenantId: "tenant" }, to: "/admin" },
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

  it.each([
    ["district_admin", "/admin"],
    ["district_admin", "/admin/sponsor"],
    ["school_admin", "/admin/school/classes"],
    ["sped_lead", "/admin/school/sped"],
  ])("hydrates the %s frame at %s with matching panel controls", async (adminRole, path) => {
    role(adminRole);
    state.path = path;
    const frame = (
      <NextIntlClientProvider locale="en" messages={shellMessages("en")} timeZone="UTC">
        {await AdminLayout({ children: <p>Current page</p> })}
      </NextIntlClientProvider>
    );
    // The route can occupy a different React tree slot in the browser
    // without changing the HTML. Reproduce that with an empty sibling.
    const container = document.createElement("div");
    document.body.append(container);
    const errors: unknown[] = [];
    const log = vi.spyOn(console, "error").mockImplementation((...args) => { errors.push(args); });
    let root: Root | undefined;
    try {
      container.innerHTML = renderToString(<>{frame}{null}</>);
      await act(async () => {
        root = hydrateRoot(container, <>{null}{frame}</>, {
          onRecoverableError: (error) => { errors.push(error); },
        });
      });
      expect(errors).toEqual([]);
      const triggers = [...container.querySelectorAll("header button[popovertarget][aria-controls]")];
      expect(triggers).toHaveLength(3);
      const ids = triggers.map(button => button.getAttribute("aria-controls"));
      expect(new Set(ids).size).toBe(3);
      for (const button of triggers) {
        const target = button.getAttribute("popovertarget")!;
        expect(button.getAttribute("aria-controls")).toBe(target);
        const panel = document.getElementById(target);
        expect(panel?.getAttribute("role")).toBe("dialog");
        expect(panel?.getAttribute("aria-label")).toBe(button.getAttribute("aria-label"));
        expect(panel?.querySelector("button[popovertargetaction=hide]")?.getAttribute("popovertarget")).toBe(target);
      }
    } finally {
      log.mockRestore();
      await act(async () => { root?.unmount(); });
      container.remove();
    }
  });

  it("keeps the shared board's generated labels paired when the frame module resolves during hydration", async () => {
    let complete!: (matches: boolean) => void;
    const hydrated = new Promise<boolean>((resolve) => { complete = resolve; });
    function Probe() {
      const id = useId();
      const ref = useRef<HTMLSpanElement>(null);
      useLayoutEffect(() => { complete(ref.current?.id === id); }, [id]);
      return <span hidden id={id} ref={ref} />;
    }

    const layout = await AdminLayout({
      children: (
        <Board title="Reviews" empty="None"
          stages={[{ id: "due", label: "Due", count: "1", cards: [<Probe key="check" />] }]} />
      ),
    });

    // Flight loads the client boundary lazily. Keep the real frame, its
    // server ancestors and all its props, changing only module timing.
    const LazyFrame = lazy(async () => ({ default: ConsoleFrame }));
    function client(node: ReactNode): ReactNode {
      if (!isValidElement<ComponentProps<typeof ConsoleFrame>>(node)) return node;
      if (node.type === ConsoleFrame) return <LazyFrame {...node.props} />;
      return cloneElement(node, {}, client(node.props.children));
    }

    // Next's segment has two slots: layer assets, then the server layout.
    // Hydrate at normal priority: act would flush the lazy boundary synchronously.
    const segment = (content: ReactNode) => (
      <NextIntlClientProvider locale="en" messages={shellMessages("en")} timeZone="UTC">
        <Suspense fallback={null}>{null}{content}</Suspense>
      </NextIntlClientProvider>
    );
    const container = document.createElement("div");
    document.body.append(container);
    const errors: unknown[] = [];
    const log = vi.spyOn(console, "error").mockImplementation((...args) => { errors.push(args); });
    let root: Root | undefined;
    try {
      container.innerHTML = renderToString(segment(layout));
      const board = within(container).getByRole("region", { name: "Reviews" });
      root = hydrateRoot(container, segment(client(layout)), {
        onRecoverableError: (error) => { errors.push(error); },
      });
      expect(await hydrated).toBe(true);
      expect(errors).toEqual([]);
      expect(within(container).getByRole("region", { name: "Reviews" })).toBe(board);
      expect(board.getAttribute("aria-labelledby")).toBe(board.querySelector("h2")?.id);
    } finally {
      log.mockRestore();
      await act(async () => { root?.unmount(); });
      container.remove();
    }
  });

  it.each([
    ["district_admin", "en"],
    ["district_admin", "ar"],
    ["school_admin", "en"],
    ["school_admin", "ar"],
  ] as const)("shows and announces the role word for %s in %s", async (adminRole, locale) => {
    state.locale = locale;
    role(adminRole);
    await show();

    const roleWord = shellMessages(locale).admin.roles[adminRole];
    const campus = adminRole === "school_admin" ? "North school" : null;
    const name = ["Sample organization", roleWord, campus, labels[locale].scope].filter(Boolean).join(" · ");
    expect(screen.getByRole("banner").querySelector("small")?.textContent).toBe(roleWord);
    const trigger = within(screen.getByRole("banner")).getByRole("button", { name });
    expect(within(trigger).getByText(roleWord)).toBeTruthy();
  });

  it.each(["en", "ar"] as const)("names the sponsor home and uses a neutral role for %s", async locale => {
    state.path = "/admin/sponsor";
    state.locale = locale;
    await show();
    const words = labels[locale];
    const nav = within(screen.getByRole("navigation"));
    expect(nav.getByRole("link", { current: "page" }).textContent).toBe(sectionLabel(locale, "Home"));
    expect(screen.getByRole("banner").querySelector("small")?.textContent).toBe(words.admin);
    expect(screen.getByRole("link", { name: words.goHome }).getAttribute("href")).toBe(state.path);
  });

  it("offers a verified district administrator a way back without importing district search", async () => {
    state.path = "/admin/sponsor";
    state.query = "period=30d";
    await show();
    const back = screen.getByRole("link", { name: labels.en.district });
    expect(back.getAttribute("href")).toBe("/admin?period=30d");
    await userEvent.setup().keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("combobox")).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(2);
  });

  it("uses only existing sponsor pages in navigation and command search", async () => {
    state.path = "/admin/sponsor";
    state.context.mockResolvedValue(null);
    await show(await SponsorPage());
    expect(screen.queryByRole("link", { name: labels.en.district })).toBeNull();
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
    expect(screen.queryByRole("link", { name: labels.en.district })).toBeNull();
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

  it("E5: restores popover focus to trigger on Escape or close button, never when dismissed by clicking elsewhere", async () => {
    await show(<button type="button">Outside target</button>);
    const helpTrigger = document.querySelector<HTMLButtonElement>('button[aria-controls="admin-dashboard-help"]')!;
    const helpDialog = document.getElementById("admin-dashboard-help")!;
    const outsideButton = screen.getByRole("button", { name: "Outside target" });

    // Light dismissal by clicking an outside control: focus moves to outsideButton and must stay there.
    helpTrigger.focus();
    outsideButton.focus();
    const outsideClose = new Event("toggle");
    Object.defineProperty(outsideClose, "newState", { value: "closed" });
    act(() => {
      helpDialog.dispatchEvent(outsideClose);
    });
    expect(document.activeElement).toBe(outsideButton);

    // Dismissing with Escape inside the dialog restores focus to the trigger.
    const closeBtn = within(helpDialog).getByRole("button", { name: en.common.actions.close, hidden: true });
    closeBtn.focus();
    act(() => {
      helpDialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.activeElement).toBe(helpTrigger);
  });
});
