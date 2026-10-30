// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string, v?: Record<string, unknown>) => `${ns}.${key}${v ? JSON.stringify(v) : ""}`,
}));

const readPlan = vi.fn();
vi.mock("@/lib/api/learner-plan", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/learner-plan")>()),
  readAgentLearningPlan: (...a: unknown[]) => readPlan(...a),
}));
const getInterests = vi.fn();
const actOn = vi.fn();
vi.mock("@/lib/api/learner-interests", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/learner-interests")>()),
  getLearnerInterests: () => getInterests(),
  actOnLearnerInterest: (...a: unknown[]) => actOn(...a),
}));

import { TeachingPlanChip } from "./TeachingPlanChip";
import { publishTeachingPlanSource, clearTeachingPlanSourceForAgent, resetTeachingPlanSources } from "@/lib/lesson-shell/teachingPlan";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
});
beforeEach(() => {
  resetTeachingPlanSources();
  readPlan.mockReset();
  getInterests.mockReset();
  actOn.mockReset();
});

async function mount(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<React.StrictMode>{el}</React.StrictMode>));
  return host;
}
const flush = () => act(async () => {});
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
async function click(id: string) {
  await act(async () => q(id)!.click());
}

const plan = (v = 1) => ({
  kind: "ready",
  plan: {
    planId: `plan-${v}`,
    planVersion: v,
    goal: "Explain how energy moves through an ecosystem",
    whyThis: "We start from what you already know, practice together, then you show it on your own.",
    stages: [{ segmentId: "s1", stage: "learn", responseMethodOptions: ["selection", "aac_symbol"] }],
    status: "active",
  },
});
const interests = (state: "active" | "paused" | "stopped") => ({
  status: "success",
  data: {
    learnerId: "L1",
    interests: [{ slug: "ocean", state, pausedUntil: null, active: state === "active", reasonCode: "self_pick" }],
    scored: [],
    topTheme: state === "active" ? { slug: "ocean", label: "Ocean", reasonCode: "self_pick" } : null,
  },
});
const source = (lessonSessionId = "run-A", agentSessionId = "agent-A", negotiatedLevel: string | null = "SUPPORTED") =>
  publishTeachingPlanSource({ lessonSessionId, sessionRoute: "/api/tutor/agent/session", agentSessionId, negotiatedLevel });

describe("TeachingPlanChip", () => {
  it("shows only confirmed step usage and hints from available offers", async () => {
    readPlan.mockResolvedValue(plan()); getInterests.mockResolvedValue(interests("active")); source();
    const representations = { status: "applied", applied: { kind: "plain_example" }, offers: { offers: [{ kind: "nature_example", available: true }] } } as unknown as import("@/lib/lesson-shell/representations").RepresentationState;
    await mount(<TeachingPlanChip sessionId="run-A" representations={representations} />); await flush(); await click("teaching-plan-chip");
    expect(q("teaching-plan-step-representation")?.textContent).toContain("redteamD01.representation.stepUses");
    expect(q("teaching-plan-step-hint")).not.toBeNull();
    await act(async () => root!.render(<React.StrictMode><TeachingPlanChip sessionId="run-A" representations={{ ...representations, applied: { ...representations.applied!, kind: "simplify_words" } }} /></React.StrictMode>));
    expect(q("teaching-plan-step-representation")?.textContent).toContain("redteamD01.representation.simplifyWords");
    await act(async () => root!.render(<TeachingPlanChip sessionId="run-A" representations={{ ...representations, status: "unavailable" }} />));
    expect(q("teaching-plan-step-hint")).toBeNull();
    await act(async () => root!.render(<TeachingPlanChip sessionId="run-A" representations={{ status: "idle", offers: null }} />));
    expect(q("teaching-plan-step-representation")).toBeNull(); expect(q("teaching-plan-step-hint")).toBeNull();
  });
  it("renders nothing without a published agent session, and nothing when the server has no plan", async () => {
    await mount(<TeachingPlanChip sessionId="run-A" />);
    expect(q("teaching-plan")).toBeNull();
    readPlan.mockResolvedValue({ kind: "none" });
    await act(async () => source());
    await flush();
    expect(q("teaching-plan")).toBeNull();
    expect(readPlan).toHaveBeenCalledWith("/api/tutor/agent/session", "agent-A");
  });

  it("shows the server goal, why and response methods verbatim", async () => {
    readPlan.mockResolvedValue(plan(1));
    getInterests.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "x" } });
    source();
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    expect(q("teaching-plan")!.dataset.planVersion).toBe("1");
    await click("teaching-plan-chip");
    expect(q("teaching-plan-chip")!.getAttribute("aria-expanded")).toBe("true");
    expect(q("teaching-plan-goal")!.textContent).toBe("Explain how energy moves through an ecosystem");
    expect(q("teaching-plan-why")!.textContent).toContain("practice together");
    const methods = [...q("teaching-plan-methods")!.querySelectorAll("li")].map((li) => li.dataset.method);
    expect(methods).toEqual(["selection", "aac_symbol"]);
    // A non-learner / unreadable interests read offers no theme control at all.
    expect(q("teaching-plan-theme")).toBeNull();
  });

  it("hides for pre-symbolic delivery", async () => {
    readPlan.mockResolvedValue(plan(1));
    source("run-A", "agent-A", "PRE_SYMBOLIC");
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    expect(q("teaching-plan")).toBeNull();
  });

  it("a stop is a request until the service returns the stopped state, then offers undo", async () => {
    readPlan.mockResolvedValue(plan(1));
    getInterests.mockResolvedValue(interests("active"));
    let resolveAct!: (v: unknown) => void;
    actOn.mockReturnValueOnce(new Promise((r) => (resolveAct = r)));
    source();
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    await click("teaching-plan-chip");
    await flush();
    expect(q("teaching-plan-theme")!.dataset.themeState).toBe("idle");
    await click("teaching-plan-theme-stop");
    expect(actOn).toHaveBeenCalledWith("ocean", "stop");
    expect(q("teaching-plan-theme")!.dataset.themeState).toBe("pending");
    expect(q("teaching-plan-theme")!.getAttribute("aria-busy")).toBe("true");
    expect((q("teaching-plan-theme-stop") as HTMLButtonElement).disabled).toBe(true);
    expect(q("teaching-plan-theme-saved")).toBeNull();
    await act(async () => resolveAct(interests("stopped")));
    expect(q("teaching-plan-theme-saved")!.dataset.result).toBe("stopped");
    expect(host.textContent).toContain("theme.thisLessonNote");
    actOn.mockResolvedValueOnce(interests("active"));
    await click("teaching-plan-theme-undo");
    expect(actOn).toHaveBeenLastCalledWith("ocean", "use");
    expect(q("teaching-plan-theme-saved")!.dataset.result).toBe("restored");
  });

  it("a failed or contradicted action says nothing changed and keeps the choices", async () => {
    readPlan.mockResolvedValue(plan(1));
    getInterests.mockResolvedValue(interests("active"));
    actOn.mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "x" } });
    source();
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    await click("teaching-plan-chip");
    await flush();
    await click("teaching-plan-theme-not-today");
    expect(q("teaching-plan-theme-failed")).not.toBeNull();
    expect(q("teaching-plan-theme-saved")).toBeNull();
    // 200 but the list still says active: not confirmed, so not "Saved".
    actOn.mockResolvedValueOnce(interests("active"));
    await click("teaching-plan-theme-not-today");
    expect(q("teaching-plan-theme-failed")).not.toBeNull();
    actOn.mockResolvedValueOnce(interests("paused"));
    await click("teaching-plan-theme-not-today");
    expect(q("teaching-plan-theme-saved")!.dataset.result).toBe("paused");
  });

  it("keeps the last confirmed plan with an honest problem line, and marks a newer version", async () => {
    // StrictMode re-runs effects, so the read answers from a switchable value.
    let current: unknown = plan(1);
    readPlan.mockImplementation(async () => current);
    getInterests.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "x" } });
    source();
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    current = { kind: "unavailable", offline: true };
    await click("teaching-plan-chip");
    await flush();
    expect(q("teaching-plan-problem")!.dataset.problem).toBe("offline");
    expect(q("teaching-plan-goal")).not.toBeNull();
    current = plan(2);
    await act(async () => window.dispatchEvent(new Event("online")));
    await flush();
    expect(q("teaching-plan-problem")).toBeNull();
    expect(q("teaching-plan-updated")).not.toBeNull();
    expect(q("teaching-plan")!.dataset.planVersion).toBe("2");
  });

  it("never carries one lesson run's plan or theme into another (siblings, re-entry)", async () => {
    readPlan.mockResolvedValue(plan(1));
    getInterests.mockResolvedValue(interests("active"));
    source("run-A", "agent-A");
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    await click("teaching-plan-chip");
    await flush();
    expect(q("teaching-plan-theme")).not.toBeNull();
    // Sibling's run: no source published for it yet → nothing renders.
    await act(async () => root!.render(<React.StrictMode><TeachingPlanChip sessionId="run-B" /></React.StrictMode>));
    expect(q("teaching-plan")).toBeNull();
    readPlan.mockResolvedValue({ ...plan(1), plan: { ...plan(1).plan, goal: "Sibling goal" } });
    await act(async () => source("run-B", "agent-B"));
    await flush();
    expect(readPlan).toHaveBeenLastCalledWith("/api/tutor/agent/session", "agent-B");
    expect(q("teaching-plan-chip")!.getAttribute("aria-expanded")).toBe("false");
    // Closing the agent session withdraws the handle.
    await act(async () => clearTeachingPlanSourceForAgent("agent-B"));
    expect(q("teaching-plan")).toBeNull();
  });

  it("a late theme answer for a previous run never lands on the next run", async () => {
    readPlan.mockResolvedValue(plan(1));
    getInterests.mockResolvedValue(interests("active"));
    let resolveAct!: (v: unknown) => void;
    actOn.mockReturnValueOnce(new Promise((r) => (resolveAct = r)));
    source("run-A", "agent-A");
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    await click("teaching-plan-chip");
    await flush();
    await click("teaching-plan-theme-stop");
    expect(q("teaching-plan-theme")!.dataset.themeState).toBe("pending");
    getInterests.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "x" } });
    await act(async () => source("run-B", "agent-B"));
    await act(async () => root!.render(<React.StrictMode><TeachingPlanChip sessionId="run-B" /></React.StrictMode>));
    await flush();
    await click("teaching-plan-chip");
    await flush();
    await act(async () => resolveAct(interests("stopped")));
    expect(q("teaching-plan-theme")).toBeNull();
    expect(q("teaching-plan-theme-saved")).toBeNull();
  });

  it("Escape closes the dialog and returns focus to the trigger", async () => {
    readPlan.mockResolvedValue(plan(1));
    getInterests.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "x" } });
    source();
    await mount(<TeachingPlanChip sessionId="run-A" />);
    await flush();
    await click("teaching-plan-chip");
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => {
      host.querySelector('[role="dialog"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(q("teaching-plan-chip"));
  });
});
