// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { orgSections } from "../sections";
import { OrgChrome } from "./OrgChrome";
import { activeSection, commands, currentCampus, scopedHref } from "./navigation";
import labels from "./labels.json";

const mocks = vi.hoisted(() => ({
  push: vi.fn(), learners: vi.fn(), staff: vi.fn(), school: "second",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/school/learners",
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams({ school: mocks.school, period: "30d" }),
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/lib/api/school-learners", () => ({
  listSchoolLearners: mocks.learners, EMPTY_LEARNER_QUERY: {},
}));
vi.mock("@/lib/api", () => ({ fetchSchoolStaffPage: mocks.staff }));
vi.mock("@/components/admin/AdminScopeSwitcher", () => ({ AdminScopeSwitcher: () => null }));
vi.mock("@/components/admin/AdminNotificationsBell", () => ({ AdminNotificationsBell: () => null }));

function open(role: "school_admin" | "sped_lead" = "school_admin") {
  render(<OrgChrome primary="first" allowed={["first", "second"]}
    campuses={[{ id: "first", name: "North" }, { id: "second", name: "South" }]}
    words={labels.en} name="User" orgName="District" roleLabel={role} role={role}
    areaLabel="Administration" account={null} avatar={null} sections={orgSections(role, "en")} />);
  return userEvent.setup();
}

afterEach(() => {
  cleanup();
  mocks.school = "second";
  vi.clearAllMocks();
  sessionStorage.clear();
});

describe("customer workspace shell", () => {
  it("recognizes visible children without matching similar siblings", () => {
    const sections = orgSections("school_admin", "en");
    expect(activeSection(sections, "/admin/school/learners/abc")).toBe("people");
    expect(activeSection(sections, "/admin/school/learners-extra")).toBeUndefined();
    expect(activeSection(sections, "/admin/school/launch/sa2")).toBe("setup");
    expect(activeSection(sections, "/admin/district/exports")).toBeUndefined();
    expect(commands(orgSections("parent", "en"))).toEqual([]);
  });

  it("preserves queries and anchors without appending campus to district actions", () => {
    expect(scopedHref("/admin/school/staff?q=smith#table", "a b")).toBe("/admin/school/staff?q=smith&school=a+b#table");
    expect(scopedHref("/admin/district/exports", "first")).toBe("/admin/district/exports");
    expect(currentCampus("first", ["first", "second"], "unknown")).toBeNull();
    expect(currentCampus(null, ["first", "second"], null)).toBeNull();
  });

  it("opens the assignment switcher and closes it from the keyboard", async () => {
    const user = open();
    expect(screen.getByRole("link", { name: "People" }).getAttribute("href")).toBe("/admin/workspace/people?school=second&period=30d");
    await user.keyboard("{Alt>}s{/Alt}");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("link", { name: "North" }).getAttribute("href")).toBe("/admin?school=first&period=30d");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("routes commands in the selected school without persisting school identifiers", async () => {
    const user = open();
    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("combobox");
    await user.type(input, "People{Enter}");
    expect(mocks.push).toHaveBeenCalledWith("/admin/workspace/people?school=second&period=30d");
    expect(sessionStorage.getItem("aivo.admin.jump.recents")).not.toContain("second");
  });

  it.each(["school_admin", "sped_lead"] as const)("never searches a fallback directory for an invalid campus (%s)", async (role) => {
    mocks.school = "denied";
    const user = open(role);
    expect(screen.getByText(labels.en.denied)).toBeTruthy();
    if (role === "sped_lead") expect(screen.queryByRole("link", { name: "People" })).toBeNull();
    await user.keyboard("{Control>}k{/Control}");
    await user.type(await screen.findByRole("combobox"), "zzzz");
    expect(await screen.findByText("admin.jump.noMatches")).toBeTruthy();
    expect(mocks.learners).not.toHaveBeenCalled();
    expect(mocks.staff).not.toHaveBeenCalled();
  });
});
