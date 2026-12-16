// @vitest-environment jsdom
import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ParentLayout from "../layout";
import CaregiverLayout from "../../caregiver/layout";
import en from "../../../../messages/en.json";

const io = vi.hoisted(() => ({
  flag: vi.fn(),
  role: vi.fn(),
  current: vi.fn(),
  path: vi.fn(),
  query: vi.fn(),
  parent: vi.fn(),
  caregiver: vi.fn(),
  setLearner: vi.fn(),
  focus: vi.fn(),
  params: vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductFamilyEnabled: io.flag }));
vi.mock("@/lib/auth/session", () => ({ requireRole: io.role, getCurrentUser: io.current }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/app/parent/focus/focus-rollout-ui", () => ({ resolveFocusRolloutUiState: io.focus }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("next/navigation", () => ({ usePathname: io.path, useSearchParams: io.query, useParams: io.params }));
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: io.parent,
  ParentLearnerProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/caregiver/CaregiverScope", () => ({
  useCaregiverScope: io.caregiver,
  CaregiverScopeProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <div data-testid="denied" /> }));
vi.mock("@/components/shell/RoleAppShell", () => ({
  RoleAppShell: ({ children }: { children: ReactNode }) => <div data-testid="old-role-shell">{children}</div>,
}));
vi.mock("@/components/shell/ResponsiveNavigation", () => ({
  ResponsiveNavigation: () => <nav data-testid="old-parent-nav" />,
  CONTENT_BOTTOM_PADDING: "",
}));
vi.mock("@/components/shell/nav-config", () => ({ webDestinationVisible: () => true }));
vi.mock("@/components/shell/useNavBadges", () => ({ useNavBadges: () => () => null }));
vi.mock("@/components/parent/ParentTopbar", () => ({ ParentTopbar: () => <div data-testid="old-topbar" /> }));
vi.mock("@/components/parent/privacy/ThirdPartyAiConsentPrompt", () => ({
  ThirdPartyAiConsentPrompt: () => <div data-testid="consent" />,
}));
vi.mock("@/components/states/AccessStates", () => ({ AccessRevoked: () => <div data-testid="revoked" /> }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({
  LanguageSwitcher: () => <button data-testid="language" />,
}));
vi.mock("@/components/auth/SignOutForm", () => ({
  SignOutForm: ({ children }: { children: ReactNode }) => <form data-testid="sign-out">{children}</form>,
}));

const learner = { id: "learner-a", firstName: "Sample" };
const parent = { id: "account", tenantId: "tenant", role: "parent", name: "Example", initials: "EX" };
const child = <article data-testid="page" />;
const grant = {
  userId: "account",
  learnerId: learner.id,
  relationship: "caregiver",
  status: "ACCEPTED",
  permissions: ["caregiver.progress.view"],
};
function scope(overrides = {}) {
  io.caregiver.mockReturnValue({
    status: "ready",
    activeLearnerId: learner.id,
    activeLearner: { learnerId: learner.id, relationship: "caregiver" },
    learners: [{ learnerId: learner.id }],
    effective: { grants: [grant] },
    nameFor: () => learner.firstName,
    setActiveLearnerId: io.setLearner,
    ...overrides,
  });
}
function mount(node: ReactNode, locale = "en") {
  const url = new NodeURL(`../../../../messages/${locale}.json`, import.meta.url);
  const { parent, caregiver, brand, nav, auth, mobile, familyIep, common } =
    locale === "en" ? en : JSON.parse(readFileSync(url, "utf8"));
  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={{ parent, caregiver, brand, nav, auth, mobile, familyIep, common }}
      onError={(e) => {
        throw e;
      }}
    >
      {node}
    </NextIntlClientProvider>,
  );
}
async function show(role = "parent", locale = "en") {
  io.role.mockResolvedValue({ user: { ...parent, role }, allowed: true });
  io.path.mockReturnValue(role === "parent" ? "/parent/progress" : "/caregiver");
  const Layout = role === "parent" ? ParentLayout : CaregiverLayout;
  return mount(await Layout({ children: child }), locale);
}
function destinations() {
  return within(screen.getByRole("navigation"))
    .getAllByRole("link")
    .map((a) => a.getAttribute("href"));
}
beforeEach(() => {
  vi.resetAllMocks();
  io.flag.mockResolvedValue(true);
  io.current.mockResolvedValue(parent);
  io.focus.mockResolvedValue({ focusSessions: false });
  io.params.mockReturnValue({});
  io.query.mockReturnValue(new URLSearchParams());
  io.parent.mockReturnValue({
    status: "success",
    learners: [learner],
    activeLearner: learner,
    setActiveLearnerId: io.setLearner,
  });
  scope();
});
afterEach(cleanup);

describe("family workspace boundary", () => {
  it.each(["parent", "caregiver"])("preserves the %s role gate before resolving the flag", async (role) => {
    io.role.mockResolvedValue({ allowed: false, user: parent });
    const Layout = role === "parent" ? ParentLayout : CaregiverLayout;
    mount(await Layout({ children: child }));
    expect(io.role).toHaveBeenCalledWith([role]);
    expect(io.flag).not.toHaveBeenCalled();
    expect(screen.getByTestId("denied")).toBeTruthy();
    expect(screen.queryByTestId("page")).toBeNull();
  });
  it.each(["parent", "caregiver"])("preserves the %s frame with the flag off", async (role) => {
    io.flag.mockResolvedValue(false);
    await show(role);
    expect(screen.getByTestId(role === "parent" ? "old-parent-nav" : "old-role-shell")).toBeTruthy();
    expect(screen.getByTestId("page")).toBeTruthy();
    expect(io.caregiver).not.toHaveBeenCalled();
  });
  it.each([false, true])("keeps device handoff outside learner context, flag %s", async (enabled) => {
    io.flag.mockResolvedValue(enabled);
    io.path.mockReturnValue("/parent/home");
    io.query.mockReturnValue(new URLSearchParams("pinReset=1"));
    io.role.mockResolvedValue({ allowed: true, user: parent });
    mount(await ParentLayout({ children: child }));
    expect(screen.getByTestId("page")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByTestId("consent")).toBeNull();
    expect(io.parent).not.toHaveBeenCalled();
  });
  it.each(["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
    "keeps four parent destinations, settings and privacy in %s",
    async (locale) => {
      await show("parent", locale);
      expect(destinations()).toEqual([
        "/parent/home",
        "/parent/progress",
        "/parent/learners/learner-a/iep",
        "/parent/messages",
      ]);
      expect(screen.getAllByRole("img")).toHaveLength(1);
      expect(screen.getByTestId("consent")).toBeTruthy();
      expect(screen.getByTestId("language")).toBeTruthy();
      expect(screen.getByTestId("page")).toBeTruthy();
      expect(document.querySelector('[aria-current="page"]')?.getAttribute("href")).toBe("/parent/progress");
      fireEvent.click(screen.getByRole("button", { name: /Example/ }));
      for (const href of [
        "/parent/settings",
        "/parent/settings?tab=accessibility",
        "/parent/billing",
        "/parent/privacy",
        "/parent/team",
      ]) {
        expect(document.querySelector(`a[href="${href}"]`)).toBeTruthy();
      }
      expect(screen.getByTestId("sign-out")).toBeTruthy();
      expect(document.querySelector('a[href="/parent/focus"]')).toBeNull();
    },
  );
  it("does not guess a learner or show a plan when the roster is unresolved", async () => {
    io.parent.mockReturnValue({ status: "loading", learners: [] });
    await show();
    expect(destinations()).toEqual(["/parent/home", "/parent/messages"]);
  });
  it("retains revocation notice, authorized learner changes and Focus rollout", async () => {
    io.focus.mockResolvedValue({ focusSessions: true });
    io.parent.mockReturnValue({
      status: "success",
      learners: [learner, { id: "second", firstName: "Second" }],
      activeLearner: learner,
      setActiveLearnerId: io.setLearner,
      notice: "access.revoked",
    });
    await show();
    expect(screen.getByTestId("revoked")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "second" } });
    expect(io.setLearner).toHaveBeenCalledWith("second");
    fireEvent.click(screen.getByRole("button", { name: /Example/ }));
    expect(document.querySelector('a[href="/parent/focus"]')).toBeTruthy();
  });
  it("limits caregiver links to active grants, without a parent menu", async () => {
    await show("caregiver");
    expect(destinations()).toEqual(["/caregiver", "/caregiver/progress"]);
    fireEvent.click(screen.getByRole("button", { name: /Example/ }));
    expect(document.querySelector('a[href^="/parent"]')).toBeNull();
    expect(document.querySelector('a[href^="/family"]')).toBeNull();
    expect(screen.getByTestId("sign-out")).toBeTruthy();
  });
  it.each(["caregiver.message.teacher", "caregiver.message.therapist"])(
    "routes advisory goals and messages under %s",
    async (key) => {
      scope({ effective: { grants: [{ ...grant, permissions: ["caregiver.goals.view", key] }] } });
      await show("caregiver", "ar");
      expect(destinations()).toEqual(["/caregiver", "/caregiver/goals", "/caregiver/messages"]);
    },
  );
  it.each([
    { status: "loading" },
    { status: "error" },
    { revoked: true },
    { suspended: true },
    { activeLearnerId: null },
    { effective: null },
    ...[
      { learnerId: "other" },
      { relationship: "guardian" },
      { userId: "other" },
      { status: "REVOKED" },
      { status: "SUSPENDED" },
    ].map((change) => ({ effective: { grants: [{ ...grant, ...change }] } })),
  ])("omits scoped destinations for an unresolved or mismatched caregiver grant %#", async (overrides) => {
    scope(overrides);
    await show("caregiver");
    expect(destinations()).toEqual(["/caregiver"]);
    expect(screen.getByTestId("page")).toBeTruthy();
  });
});

describe("existing family plan pages", () => {
  async function showFamily() {
    const { default: Layout } = await import("../../family/[learnerId]/layout");
    io.path.mockReturnValue("/family/learner-a/consent");
    return mount(await Layout({ params: Promise.resolve({ learnerId: "learner-a" }), children: child }));
  }
  it("adds no wrapper or role read when off", async () => {
    io.flag.mockResolvedValue(false);
    await showFamily();
    expect(screen.getByTestId("page")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(io.current).not.toHaveBeenCalled();
  });
  it.each([null, { ...parent, role: "caregiver" }])(
    "leaves non-parent refusal to the existing route",
    async (user) => {
      io.current.mockResolvedValue(user);
      await showFamily();
      expect(screen.getByTestId("page")).toBeTruthy();
      expect(screen.queryByRole("navigation")).toBeNull();
      expect(io.parent).not.toHaveBeenCalled();
    },
  );
  it("keeps the same learner across plan decisions, without starting a second roster", async () => {
    await showFamily();
    expect(destinations()).toEqual([
      "/parent/home",
      "/family/learner-a/progress",
      "/family/learner-a/iep",
      "/parent/messages",
    ]);
    expect(screen.getByTestId("page")).toBeTruthy();
    expect(io.parent).not.toHaveBeenCalled();
    expect(screen.queryByTestId("consent")).toBeNull();
    expect(document.querySelector('[aria-current="page"]')?.getAttribute("href")).toBe(
      "/family/learner-a/iep",
    );
  });
});

describe("parent inbox filter", () => {
  it.each(["messages", "notifications"])("links the two existing inbox views from %s", async (view) => {
    const url = `/en/parent/${view}/`;
    io.path.mockReturnValue(url);
    io.role.mockResolvedValue({ user: parent, allowed: true });
    mount(await ParentLayout({ children: child }));
    const filter = within(screen.getByRole("main")).getByRole("navigation", { name: en.parent.nav.messages });
    const links = within(filter).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/parent/messages", "/parent/notifications"]);
    expect(links.map((a) => a.textContent)).toEqual([en.parent.nav.messages, en.parent.nav.notifications]);
    expect(
      links.filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.getAttribute("href")),
    ).toEqual([`/parent/${view}`]);
    expect(screen.getByTestId("page")).toBeTruthy();
  });
  it.each(["/caregiver/messages", "/caregiver/notifications"])(
    "never adds a parent inbox to %s",
    async (path) => {
      io.path.mockReturnValue(path);
      io.role.mockResolvedValue({ user: { ...parent, role: "caregiver" }, allowed: true });
      mount(await CaregiverLayout({ children: child }));
      expect(within(screen.getByRole("main")).queryByRole("navigation")).toBeNull();
      expect(document.querySelector('a[href^="/parent/"]')).toBeNull();
    },
  );
});

it.each([true, false])(
  "keeps secondary caregiver links within the same grant, granted %s",
  async (granted) => {
    scope({
      effective: {
        grants: [
          { ...grant, permissions: granted ? ["caregiver.resources.view", "caregiver.schedule.view"] : [] },
        ],
      },
    });
    await show("caregiver");
    fireEvent.click(screen.getByRole("button", { name: /Example/ }));
    for (const path of ["resources", "calendar", "sessions"]) {
      expect(Boolean(document.querySelector(`a[href="/caregiver/${path}"]`))).toBe(granted);
    }
  },
);
