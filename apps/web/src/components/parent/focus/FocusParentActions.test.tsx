// @vitest-environment jsdom
import { DEFAULT_FOCUS_POLICY, type FocusReleaseRole } from "@aivo/focus-contract";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FocusDeviceWire, FocusSessionWire } from "@/lib/api/wire/focus";
import en from "../../../../messages/en.json";
import { FocusActiveSessionPanel } from "./FocusActiveSessionPanel";
import { FocusPolicyCard } from "./FocusPolicyCard";

const api = vi.hoisted(() => ({
  listBrowserFocusSessions: vi.fn(),
  releaseBrowserFocusSession: vi.fn(),
  requestFocusRelease: vi.fn(),
  listFocusReleases: vi.fn(),
  getFocusPolicy: vi.fn(),
  updateFocusPolicy: vi.fn(),
}));
vi.mock("@/lib/api", () => api);

const { browser, policy, release } = en.parent.focus;
const messages = {
  parent: { focus: en.parent.focus },
  common: { states: en.common.states, actions: en.common.actions },
  errors: en.errors,
  focus: { capability: en.focus.capability },
};
const learner = { learnerId: "sample", learnerName: "Rae" };
const success = (data: unknown) => ({ status: "success", data });
const afterMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

beforeEach(() => {
  api.listBrowserFocusSessions.mockResolvedValue(success({ active: [], history: [] }));
  api.requestFocusRelease.mockResolvedValue(success({ id: "command", state: "requested" }));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function panel(sessions: FocusSessionWire[] = [], devices: FocusDeviceWire[] = []) {
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <FocusActiveSessionPanel {...learner} sessions={sessions} devices={devices} onChanged={vi.fn()} />
    </NextIntlClientProvider>
  );
}

describe("Browser Focus requests", () => {
  function show(requestedAt: string | null) {
    api.listBrowserFocusSessions.mockResolvedValue(success({
      active: [{
        id: "tab", lockMode: "strict", localDeadline: afterMinutes(25), releaseRequestedAt: requestedAt,
      }],
      history: [],
    }));
    render(panel());
    return screen.findByTestId("focus-browser-session-row");
  }

  it.each([null, "", "invalid"])("does not report an unlock request for timestamp %s", async (stamp) => {
    const row = await show(stamp);
    expect(row.textContent).toContain(learner.learnerName);
    expect(row.textContent).toContain(browser.mode.strict);
    expect(row.textContent).not.toMatch(/asked to unlock|NaN/i);
    expect(within(row).getByRole("button", { name: browser.unlock })).toBeTruthy();
  });

  it.each([
    [0, "just now"],
    [1, "1 minute ago"],
    [4, "4 minutes ago"],
  ] as const)("shows a separate request line after %i minutes", async (minutes, label) => {
    const row = await show(afterMinutes(-minutes));
    const line = within(row).getByText("Asked to unlock " + label);
    expect(line.textContent).not.toContain(learner.learnerName);
    expect(row.textContent).toContain(learner.learnerName);
  });

  it("waits for a successful read before showing an empty browser list", async () => {
    render(panel());
    expect(screen.queryByText(browser.none)).toBeNull();
    expect(screen.getByText(browser.loading)).toBeTruthy();
    await screen.findByText(browser.none);
    expect(screen.queryByText(browser.loading)).toBeNull();
  });

  it("keeps a failed list read distinct from a lesson that never started", async () => {
    api.listBrowserFocusSessions.mockResolvedValue({ status: "error", error: { code: "UNKNOWN" } });
    render(panel());
    const failure = await screen.findByRole("alert");
    expect(failure.textContent).toContain(en.errors.unavailable);
    expect(screen.queryByText(browser.none)).toBeNull();
  });
});

describe("Focus release roles", () => {
  function show(releaseRoles: FocusReleaseRole[]) {
    const config = { ...DEFAULT_FOCUS_POLICY, releaseRoles };
    api.getFocusPolicy.mockResolvedValue(success({ version: 1, config }));
    api.updateFocusPolicy.mockResolvedValue(success({}));
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <FocusPolicyCard {...learner} />
      </NextIntlClientProvider>,
    );
    return screen.findByRole("group", { name: policy.releaseRoles });
  }

  it("shows only the parent route and preserves existing roles on an unrelated edit", async () => {
    const stored: FocusReleaseRole[] = ["teacher", "parent", "district_admin", "caregiver"];
    const group = await show([...stored]);
    expect(within(group).getAllByRole("button").map((element) => element.textContent)).toEqual([policy.role.parent]);
    const parent = within(group).getByRole("button", { name: policy.role.parent });
    expect(parent.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(parent);
    expect(parent.getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByLabelText(policy.maxDuration), { target: { value: "32" } });
    fireEvent.click(screen.getByRole("button", { name: policy.save }));
    await waitFor(() => expect(api.updateFocusPolicy).toHaveBeenCalledWith(
      learner.learnerId, expect.objectContaining({ releaseRoles: stored, maxSessionMinutes: 32 }),
    ));
  });

  it("does not silently activate a missing parent permission", async () => {
    const group = await show(["teacher"]);
    const parent = within(group).getByRole("button", { name: policy.role.parent });
    expect(parent.getAttribute("aria-pressed")).toBe("false");
    expect(within(group).queryByText(policy.role.teacher)).toBeNull();
    expect(api.updateFocusPolicy).not.toHaveBeenCalled();
    fireEvent.click(parent);
    fireEvent.click(screen.getByRole("button", { name: policy.save }));
    await waitFor(() => expect(api.updateFocusPolicy).toHaveBeenCalledWith(
      learner.learnerId, expect.objectContaining({ releaseRoles: ["teacher", "parent"] }),
    ));
  });
});

describe("Device Focus confirmation", () => {
  const tablet = { id: "tablet", name: "Study tablet" } as FocusDeviceWire;
  function deviceSession(id = "session") {
    return {
      id, learnerId: learner.learnerId, deviceId: tablet.id, state: "active", sessionType: "quiz",
      verifiedCapability: "in_app_focus_only", requestedCapability: "in_app_focus_only",
      startedAt: afterMinutes(-5), localDeadline: afterMinutes(25),
    } as FocusSessionWire;
  }

  async function open() {
    const view = render(panel([deviceSession()], [tablet]));
    await screen.findByText(browser.none);
    fireEvent.click(screen.getByRole("button", { name: release.requestCta }));
    expect(api.requestFocusRelease).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain(learner.learnerName);
    expect(dialog.textContent).toContain(tablet.name);
    return { view, dialog: within(dialog) };
  }

  it("keeps Focus on after cancellation", async () => {
    const { dialog } = await open();
    fireEvent.click(dialog.getByRole("button", { name: release.cancel }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.requestFocusRelease).not.toHaveBeenCalled();
  });

  it("sends one request for the named device and waits for verification", async () => {
    const { dialog } = await open();
    fireEvent.click(dialog.getByRole("button", { name: release.requestCta }));
    await screen.findByText(release.status.requested);
    expect(screen.queryByText(release.status.completed)).toBeNull();
    expect(api.requestFocusRelease).toHaveBeenCalledTimes(1);
    expect(api.requestFocusRelease).toHaveBeenCalledWith(learner.learnerId, tablet.id);
  });

  it("requires fresh confirmation before a release retry", async () => {
    api.requestFocusRelease.mockResolvedValueOnce(success({ id: "original", state: "failed" }));
    const { dialog } = await open();
    fireEvent.click(dialog.getByRole("button", { name: release.requestCta }));
    fireEvent.click(await screen.findByRole("button", { name: release.retry }));
    expect(api.requestFocusRelease).toHaveBeenCalledTimes(1);
    const confirm = within(screen.getByRole("dialog"));
    fireEvent.click(confirm.getByRole("button", { name: release.requestCta }));
    await screen.findByText(release.status.requested);
    expect(api.requestFocusRelease).toHaveBeenCalledTimes(2);
  });

  it("drops an open confirmation if the current session changes", async () => {
    const { view } = await open();
    view.rerender(panel([deviceSession("new-session")], [tablet]));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.requestFocusRelease).not.toHaveBeenCalled();
  });
});
