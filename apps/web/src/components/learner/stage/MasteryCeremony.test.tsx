// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CeremonyState, RecognitionGrant } from "@aivo/tutor-surface-protocol";
import { presentationMarkerKey } from "@aivo/stage-runtime/learner/recognition";
import messages from "../../../../messages/en.json";
import { MasteryCeremony } from "./MasteryCeremony";
import { recognitionFixture as fixture } from "./recognition.fixture";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: navigate }) }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string, vars?: Record<string, unknown>) => {
  let text = messages.learner.recognition.ceremony[key as keyof typeof messages.learner.recognition.ceremony];
  for (const [k, v] of Object.entries(vars ?? {})) text = text.replace(`{${k}}`, String(v));
  return text;
} }));
const granted: CeremonyState = { kind: "granted", receipt: fixture.receipt, grant: fixture.grant as RecognitionGrant };
const flush = async () => { await act(async () => { await Promise.resolve(); }); };
afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { localStorage.clear(); navigate.mockClear(); });

describe("Mastery ceremony", () => {
  it.each<[CeremonyState, string]>([
    [{ kind: "saving", sessionId: "session-one", queued: false }, "Saving your work."],
    [{ kind: "saving", sessionId: "session-one", queued: true }, "Saved on this device; will sync"],
    [{ kind: "resume-needed", sessionId: "session-one" }, "Return to your lesson to finish saving."],
    [{ kind: "received", receipt: fixture.receipt, grant: "pending" }, "Saving your stars"],
    [{ kind: "received", receipt: fixture.receipt, grant: "ineligible" }, "You finished practice."],
    [granted, "You finished practice."],
  ])("renders %j honestly with an immediate stable exit", async (state, outcome) => {
    render(<MasteryCeremony accountId="account" state={state} showXp />);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    expect(screen.getByText(outcome)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Review" }).getAttribute("href")).toBe("/learner/lessons/session-one");
    expect(screen.getByRole("link", { name: "Collection" }).getAttribute("href")).toBe("/learner/rewards");
    expect(screen.queryByText(/mastered/i)).toBeNull();
    if (state.kind === "granted") {
      expect(screen.getByText("Effort stars: 2")).toBeTruthy();
      expect(screen.getByText("Experience: 21 XP")).toBeTruthy();
    } else expect(screen.queryByText(/Effort stars:|Experience:/)).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Done" })));
    expect(navigate).toHaveBeenCalledWith("/learner");
  });
  it.each([{ quiet: true }, { reducedMotion: true }])("does not attach an animation class in %j", async (mode) => {
    const view = render(<MasteryCeremony accountId="account" state={granted} {...mode} />);
    await flush();
    expect(view.container.querySelector("section")?.className).not.toContain("crossfade");
  });
  it("plays once, announces once, and updates late grants silently", async () => {
    vi.useFakeTimers();
    const view = render(<MasteryCeremony accountId="account" state={{ kind: "received", receipt: fixture.receipt, grant: "pending" }} />);
    await flush();
    expect(view.container.querySelector("section")?.className).toContain("crossfade");
    const live = view.container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe("Saving your stars");
    await act(async () => { await vi.advanceTimersByTimeAsync(180); });
    view.rerender(<MasteryCeremony accountId="account" state={granted} />);
    expect(screen.getByText("Effort stars: 2")).toBeTruthy();
    expect(live?.textContent).toBe("Saving your stars");
    expect(view.container.querySelector("section")?.className).not.toContain("crossfade");
  });
  it("does not replay a marked receipt and preserves account separation", async () => {
    localStorage.setItem(presentationMarkerKey("account", fixture.receipt.completionId), "presented");
    const view = render(<MasteryCeremony accountId="account" state={granted} early minimumTarget={96} />);
    await flush();
    expect(view.container.querySelector("section")?.className).not.toContain("crossfade");
    expect(view.container.querySelector('[aria-live="polite"]')?.textContent).toBe("");
    expect(screen.getByTestId("ceremony-done").style.getPropertyValue("--stage-action-minimum")).toBe("96px");
    view.unmount();
    const other = render(<MasteryCeremony accountId="another" state={granted} />);
    await flush();
    expect(other.container.querySelector("section")?.className).toContain("crossfade");
  });
  it("uses mastery copy only for a mastered receipt and exposes the receipt", async () => {
    render(<MasteryCeremony accountId="account" state={{ ...granted, receipt: { ...fixture.receipt, masteryStatus: "mastered" } }} />);
    expect(screen.getByText("You mastered this learning goal.")).toBeTruthy();
    expect(screen.getByLabelText("Completion details").textContent).toContain(fixture.receipt.completionId);
    expect(screen.queryByText("Experience: 21 XP")).toBeNull();
    await flush();
  });
  it("keeps storage failures static without hiding the granted data", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => { throw new Error("blocked"); });
    const view = render(<MasteryCeremony accountId="account" state={granted} />);
    await flush();
    expect(view.container.querySelector("section")?.className).not.toContain("crossfade");
    expect(screen.getByText("Effort stars: 2")).toBeTruthy();
  });
});
