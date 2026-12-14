// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import { LivingIEP } from "./LivingIEP";

const { api, toast, comments } = vi.hoisted(() => ({
  api: {
    getLivingIep: vi.fn(),
    getIepTeam: vi.fn(),
    getActivationGate: vi.fn(),
    toggleIepAccommodation: vi.fn(),
    auditLog: vi.fn(),
  },
  toast: vi.fn(),
  comments: vi.fn((_props: { onRecordChanged: () => void }) => null),
}));
vi.mock("@/lib/api", () => api);
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({ useLearnerReadingPrefs: () => ({}) }));
vi.mock("./ActivationPanel", () => ({}));
vi.mock("./TeamReviewTab", () => ({}));
vi.mock("./VersionsTab", () => ({}));
vi.mock("./SectionComments", () => ({ SectionComments: comments }));

const support = { id: "support-1", name: "Extended time", detail: "Extra time for classwork", enabled: true };
const record = (learnerId: string, enabled: boolean) => ({
  learnerId, learnerName: learnerId === "one" ? "Sam R." : "Alex L.", initials: "SR",
  grade: "4", caseManager: "Teacher", nextReview: "2027-02-20", reviewInDays: 20, status: "active",
  eligibility: { primary: "", secondary: "", reevalDue: "" }, completeness: { pct: 100, complete: 1, total: 1 },
  lastAutoUpdate: { at: "2026-12-11", source: "Team" },
  plaafp: [], accommodations: [{ ...support, enabled }], modifications: [],
});
const ok = (data: unknown) => ({ status: "success", data });
const saved = (enabled: boolean) => ok({ accommodation: { ...support, enabled } });
const copy = en.iep.accom;
const messages = {
  iep: en.iep, errors: en.errors,
  common: { actions: en.common.actions, states: en.common.states },
};
function page(learnerId = "one", readOnly = false) {
  return (
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <LivingIEP learnerId={learnerId} readOnly={readOnly} currentUserId="staff" />
    </NextIntlClientProvider>
  );
}
async function mount(readOnly = false) {
  const view = render(page("one", readOnly));
  fireEvent.click(await screen.findByRole("tab", { name: en.iep.tabs.accom }));
  return view;
}
const toggle = () => screen.getByRole("switch", { name: support.name });
const reason = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: copy.offReason });
const confirm = () => screen.getByRole<HTMLButtonElement>("button", { name: copy.offConfirm });
function ask() {
  toggle().focus();
  fireEvent.click(toggle());
  return screen.getByRole("dialog");
}
function enter(text: string) {
  fireEvent.change(reason(), { target: { value: text } });
}
async function refreshRecord() {
  // A comment can finish saving in the background after the dialog opens.
  const [props] = comments.mock.calls.at(-1)!;
  await act(async () => props.onRecordChanged());
}

beforeEach(() => {
  api.getLivingIep.mockImplementation(async (id: string) => ok(record(id, true)));
  api.getIepTeam.mockResolvedValue(ok({ lifecycleState: "active", currentVersionId: "current" }));
  api.getActivationGate.mockResolvedValue(ok(null));
  api.toggleIepAccommodation.mockResolvedValue(saved(false));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Living IEP accommodation controls", () => {
  it("uses only supported switch semantics when opening the confirmation", async () => {
    await mount();
    expect(toggle().hasAttribute("aria-haspopup")).toBe(false);
    expect(toggle().getAttribute("aria-checked")).toBe("true");
  });

  it("preserves the draft when a fresh copy of the same accommodation arrives", async () => {
    await mount();
    ask();
    enter("Reviewed with Sam");
    await refreshRecord();
    expect(api.getLivingIep).toHaveBeenCalledTimes(2);
    expect(reason().value).toBe("Reviewed with Sam");
    expect(document.activeElement).toBe(reason());
    expect(api.toggleIepAccommodation).not.toHaveBeenCalled();
    api.getLivingIep.mockResolvedValue(ok(record("one", false)));
    fireEvent.click(confirm());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.toggleIepAccommodation).toHaveBeenCalledWith("one", support.id, false, "Reviewed with Sam");
  });

  it.each(["version", "accommodation"])("discards a draft if the %s changed during refresh", async (change) => {
    await mount();
    ask();
    enter("For the previous plan");
    if (change === "version") {
      api.getIepTeam.mockResolvedValue(ok({ lifecycleState: "active", currentVersionId: "next" }));
    } else {
      const updated = record("one", true);
      updated.accommodations[0]!.detail = "Applies to reading only";
      api.getLivingIep.mockResolvedValue(ok(updated));
    }
    await refreshRecord();
    expect(screen.queryByRole("dialog")).toBeNull();
    ask();
    expect(reason().value).toBe("");
    expect(api.toggleIepAccommodation).not.toHaveBeenCalled();
  });

  it("gives the switch a 44px target and leaves a read-only record without edit controls", async () => {
    const view = await mount();
    expect(toggle().className).toContain("min-h-[44px]");
    expect(toggle().className).toContain("min-w-[44px]");
    view.rerender(page("one", true));
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText(en.iep.on)).toBeTruthy();
  });

  // jsdom has no layout. Pin the sizing rules that keep the switch reachable
  // when the input and translated add button cannot fit beside each other.
  it("allows the add controls to wrap instead of pushing the switch off a phone", async () => {
    await mount();
    const add = screen.getByRole("textbox", { name: en.iep.accom.add });
    const grid = toggle().closest(".grid");
    expect(grid?.classList.contains("grid-cols-1")).toBe(true);
    expect(grid?.contains(add)).toBe(true);
    expect(add.parentElement?.classList.contains("flex-wrap")).toBe(true);
    expect(add.classList.contains("min-w-0")).toBe(true);
  });

  it("names the learner and accommodation, states the effect and requires a nonblank reason", async () => {
    await mount();
    const dialog = ask();
    expect(dialog.getAttribute("data-primitive")).toBe("Modal");
    expect(within(dialog).getByRole("heading").textContent).toContain("Sam R.");
    expect(within(dialog).getByRole("heading").textContent).toContain(support.name);
    expect(within(dialog).getByText(copy.offEffect)).toBeTruthy();
    expect(document.activeElement).toBe(reason());
    expect(reason().required).toBe(true);
    expect(confirm().disabled).toBe(true);
    enter("   ");
    fireEvent.click(confirm());
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    expect(api.toggleIepAccommodation).not.toHaveBeenCalled();
  });

  it.each(["cancel", "escape", "backdrop"])("discards the draft on %s and restores focus", async (method) => {
    await mount();
    const trigger = toggle();
    const dialog = ask();
    enter("Discard this");
    if (method === "cancel") fireEvent.click(within(dialog).getByRole("button", { name: en.common.actions.cancel }));
    if (method === "escape") fireEvent.keyDown(reason(), { key: "Escape" });
    if (method === "backdrop") fireEvent.mouseDown(dialog.parentElement!);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(api.toggleIepAccommodation).not.toHaveBeenCalled();
    ask();
    expect(reason().value).toBe("");
  });

  it("sends the trimmed reason once, waits for the saved row and refreshes the record", async () => {
    let finish!: (value: unknown) => void;
    api.toggleIepAccommodation.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    await mount();
    const trigger = toggle();
    ask();
    enter("  The team agreed to a different support.  ");
    fireEvent.click(confirm());
    expect(api.toggleIepAccommodation).toHaveBeenCalledWith("one", support.id, false, "The team agreed to a different support.");
    expect(trigger.getAttribute("aria-checked")).toBe("true");
    expect(reason().readOnly).toBe(true);
    fireEvent.keyDown(reason(), { key: "Escape" });
    const pending = screen.getByRole<HTMLButtonElement>("button", { name: copy.saving });
    expect(pending.disabled).toBe(true);
    fireEvent.click(pending);
    expect(api.toggleIepAccommodation).toHaveBeenCalledTimes(1);
    api.getLivingIep.mockResolvedValue(ok(record("one", false)));
    await act(async () => finish(saved(false)));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    expect(api.getLivingIep).toHaveBeenCalledTimes(2);
    expect(api.getIepTeam).toHaveBeenCalledTimes(2);
    expect(api.getActivationGate).toHaveBeenCalledTimes(2);
  });

  it.each(["error", "rejection", "mismatched row"])("keeps the reason and allows retry after %s", async (failure) => {
    await mount();
    const trigger = toggle();
    ask();
    if (failure === "rejection") api.toggleIepAccommodation.mockRejectedValueOnce(new Error("private details"));
    else if (failure === "mismatched row") api.toggleIepAccommodation.mockResolvedValueOnce(ok({ accommodation: { ...support, id: "other", enabled: false } }));
    else api.toggleIepAccommodation.mockResolvedValueOnce({ status: "error", error: { code: "WRITE_FAILED", message: "private details" } });
    enter("Replaced after review");
    fireEvent.click(confirm());
    await screen.findByRole("alert");
    expect(screen.queryByText("private details")).toBeNull();
    expect(trigger.getAttribute("aria-checked")).toBe("true");
    expect(reason().value).toBe("Replaced after review");
    expect(api.getLivingIep).toHaveBeenCalledTimes(1);
    api.getLivingIep.mockResolvedValue(ok(record("one", false)));
    fireEvent.click(confirm());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.toggleIepAccommodation).toHaveBeenCalledTimes(2);
    expect(toggle().getAttribute("aria-checked")).toBe("false");
  });

  it("does not carry a reason across permission changes", async () => {
    const view = await mount();
    ask();
    enter("Discard this");
    view.rerender(page("one", true));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    view.rerender(page());
    ask();
    expect(reason().value).toBe("");
    expect(api.toggleIepAccommodation).not.toHaveBeenCalled();
  });

  it("ignores a late response after switching learners, even with the same accommodation ID", async () => {
    let finish!: (value: unknown) => void;
    api.toggleIepAccommodation.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const view = await mount();
    ask();
    enter("Reviewed with team");
    fireEvent.click(confirm());
    view.rerender(page("two"));
    await screen.findByRole("switch");
    await act(async () => finish(saved(false)));
    expect(api.getLivingIep).toHaveBeenCalledTimes(2);
    expect(toast).not.toHaveBeenCalled();
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    const dialog = ask();
    expect(dialog.textContent).toContain("Alex L.");
    expect(reason().value).toBe("");
  });

  it("still enables a support directly without requesting a reason", async () => {
    api.getLivingIep.mockResolvedValueOnce(ok(record("one", false)));
    api.toggleIepAccommodation.mockResolvedValueOnce(saved(true));
    await mount();
    fireEvent.click(toggle());
    expect(api.toggleIepAccommodation).toHaveBeenCalledWith("one", support.id, true);
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("true"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
