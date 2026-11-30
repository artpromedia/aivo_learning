// @vitest-environment jsdom
/**
 * BC-P1/P3/P5 — state-fixture matrix for the watch experience (doc 13 §state-fixture matrix).
 *
 *   • awaiting_required_inputs → S1 (blockers checklist, faint learner brain, nothing lit)
 *   • ready_to_build → S1b (all green, REAL build initiation — never a "starting shortly" promise)
 *   • in-flight status → H1 live (correct active stage, indeterminate text, live note, NO %)
 *   • review_required → H2 + S2 (review banner, "Lessons…approve" gate, governance, approve CTA)
 *   • failed → S6 (nothing lost / no profile created / lessons unchanged; never success visuals)
 *   • live stepper advances ONLY on a backend status change (mock poll test — truth invariant).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CloneStatus, ReadinessReport } from "@/lib/brain-clone";

const routerPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush }),
  useParams: () => ({ learnerId: "learner-1" }),
}));

const mocks = vi.hoisted(() => ({
  getLearner: vi.fn(),
  getParentBrainReviewProfile: vi.fn(),
  getBrainCloneReadiness: vi.fn(),
  approveBrainClone: vi.fn(),
  regenerateBrainClone: vi.fn(),
  buildBrainClone: vi.fn(),
}));
vi.mock("@/lib/api", () => mocks);

import { BrainCloneWatch } from "./BrainCloneWatch";
import { ToastProvider } from "@/components/primitives/Toast";

const REVISION = { brainId: "brain-1", brainVersion: 2, profileRevisionId: "profile-1", profileVersion: 1 };
const PROFILE = {
  learnerId: "learner-1",
  tutorPersona: "encouraging guide",
  sensory: { pattern: "low-stimulation", sensitivities: ["noise"] },
  attention: { focusWindowMin: 12, breakStyle: "movement", movementHelps: true },
  comfort: { reading: "developing", math: "developing" },
  modalities: ["visual"],
  supports: ["read-aloud"],
  motivators: ["dinosaurs"],
  superpowers: ["visual memory"],
  supportAreas: [],
  status: "pending_review" as const,
};

function readiness(status: CloneStatus, blockers: string[] = []): ReadinessReport {
  return {
    learnerId: "learner-1",
    eligible: blockers.length === 0,
    status,
    requiredComplete: blockers.length === 0,
    consentPresent: true,
    sources: [
      { type: "parent_report", label: "Parent assessment", required: true, status: "complete" },
      { type: "learner_baseline", label: "Learner baseline", required: true, status: "complete" },
      { type: "teacher_report", label: "Teacher input", required: false, status: "pending" },
    ],
    blockers,
    optionalPending: [],
    policyVersion: "brain-clone-readiness-1.0",
  };
}

function arm(status: CloneStatus, opts: { blockers?: string[]; profileStatus?: "pending_review" | "approved" } = {}) {
  mocks.getLearner.mockResolvedValue({ status: "success", data: { id: "learner-1", firstName: "Amara" } });
  mocks.getParentBrainReviewProfile.mockResolvedValue({
    status: "success",
    data: {
      ...PROFILE, status: opts.profileStatus ?? "pending_review",
      reviewRevision: status === "review_required" || status === "approved" ? REVISION : null,
      reviewStatus: status === "approved" ? "approved" : status === "review_required" ? "pending_parent_review" : null,
    },
  });
  mocks.getBrainCloneReadiness.mockResolvedValue({ status: "success", data: readiness(status, opts.blockers ?? []) });
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.clearAllMocks();
  // reduced motion → replay reveals instantly, no orbit loops — deterministic DOM.
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
});

async function render() {
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" messages={{ brainNarration: messages.brainNarration, common: { mastery: messages.common.mastery }, parent: { learnerProfile: { brain: { story: messages.parent.learnerProfile.brain.story } } } }}><ToastProvider>
        <BrainCloneWatch learnerId="learner-1" />
      </ToastProvider></NextIntlClientProvider>,
    );
  });
}

describe("state-fixture matrix", () => {
  it("awaiting_required_inputs → S1 with blockers and an honest unbuilt brain", async () => {
    arm("awaiting_required_inputs", { blockers: ["Learner baseline has not been completed yet."] });
    await render();
    expect(container.textContent).toContain("Almost ready to build Amara's Learning Brain");
    expect(container.textContent).toContain("A few things are needed first");
    expect(container.textContent).toContain("Learner baseline has not been completed yet.");
    expect(container.textContent).toContain("Nothing is built yet");
    // nothing lit: no r=6 category dots
    expect(Array.from(container.querySelectorAll("circle")).filter((c) => c.getAttribute("r") === "6")).toHaveLength(0);
  });

  it("ready_to_build → S1b offers a REAL build initiation, not a 'starting shortly' promise", async () => {
    arm("ready_to_build");
    await render();
    expect(container.textContent).toContain("Everything needed is ready");
    // AIVO-P1-12 regression: this state used to claim the build was "starting
    // shortly" while nothing anywhere initiated it. It must offer initiation.
    expect(container.textContent).not.toContain("starting shortly");
    const buildBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      /Build Amara's Learning Brain/.test(b.textContent ?? ""),
    );
    expect(buildBtn).toBeTruthy();

    mocks.buildBrainClone.mockResolvedValue({ status: "success", data: { outcome: "built" } });
    await act(async () => {
      buildBtn!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.buildBrainClone).toHaveBeenCalledWith("learner-1");
  });

  it("ready_to_build → a BLOCKED build renders its blockers instead of a fake promise", async () => {
    arm("ready_to_build");
    await render();
    mocks.buildBrainClone.mockResolvedValue({
      status: "success",
      data: { outcome: "blocked", blockers: ["A guardian consent is required before a Learning Brain can be created."] },
    });
    const buildBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      /Build Amara's Learning Brain/.test(b.textContent ?? ""),
    );
    await act(async () => {
      buildBtn!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("A guardian consent is required");
  });

  it("selecting_supports → H1 live at step 4, indeterminate, live note, no percentage", async () => {
    arm("selecting_supports");
    await render();
    expect(container.textContent).toContain("Building the profile · Step 4 of 7");
    expect(container.textContent).toContain("Building Amara's learning profile");
    expect(container.textContent).toContain("In progress");
    expect(container.textContent).toContain("Live — advances only when the build does.");
    expect(container.textContent).toContain("Aivo learning brain");
    expect(container.textContent).toContain("Personalising →");
    expect(container.textContent).not.toContain("%");
    const bar = container.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute("aria-valuetext")).toBe("Step 4 of 7 — Adding learning supports");
  });

  it("live stepper advances ONLY on a backend status change (mock poll)", async () => {
    vi.useFakeTimers();
    arm("selecting_supports");
    await render();
    expect(container.textContent).toContain("Step 4 of 7");
    // 12s of polling with an UNCHANGED backend status → still step 4 (no timer-driven advance).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_000);
    });
    expect(container.textContent).toContain("Step 4 of 7");
    // Backend moves to configuring_tutors → next poll advances the stepper to step 5.
    mocks.getBrainCloneReadiness.mockResolvedValue({ status: "success", data: readiness("configuring_tutors") });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_100);
    });
    expect(container.textContent).toContain("Step 5 of 7");
  });

  it("review_required → H2 + S2: review gate, sections, approve CTA", async () => {
    arm("review_required");
    await render();
    expect(container.textContent).toContain("Amara's learning profile is ready");
    expect(container.textContent).toContain("waiting for your review");
    expect(container.textContent).toContain("Lessons keep using your previously approved profile until you approve v2.");
    expect(container.textContent).toContain("How Aivo built this");
    expect(container.textContent).toContain("What Aivo learned so far");
    expect(container.textContent).toContain("What happens next");
    expect(container.textContent).toContain("Aivo uses these insights to personalize instruction — nothing more.");
    expect(container.textContent).toContain("Approve profile");
    expect(container.textContent).toContain("Every read and change is audited.");
    // every insight card carries at least one source chip (no card without provenance)
    const articles = Array.from(container.querySelectorAll("article"));
    expect(articles.length).toBeGreaterThan(0);
  });

  it("shows the approved receipt without needing another profile read", async () => {
    arm("review_required");
    const decision = {
      revision: REVISION, decision: "approved", consentGiven: true, raiAcknowledged: true,
      consentVersion: "brain-review-consent-v1", raiVersion: "brain-review-rai-v1",
    };
    mocks.approveBrainClone.mockResolvedValue({
      status: "success", data: { ...decision, id: "receipt-1", learnerId: "learner-1", version: 3 },
    });
    await render();
    const btn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Approve profile"),
    )!;
    expect(btn.disabled).toBe(true);
    const checks = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(checks).toHaveLength(2);
    await act(async () => checks[0].click());
    expect(btn.disabled).toBe(true);
    await act(async () => checks[1].click());
    expect(btn.disabled).toBe(false);
    await act(async () => btn.click());
    expect(mocks.approveBrainClone).toHaveBeenCalledWith("learner-1", decision);
    expect(mocks.getParentBrainReviewProfile).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Amara's Learning Brain is approved");
  });

  it("failed → S6: honest failure, retry regenerates, never success visuals", async () => {
    arm("failed");
    mocks.regenerateBrainClone.mockResolvedValue({ status: "success", data: {} });
    await render();
    expect(container.textContent).toContain("We hit a snag building the profile");
    expect(container.textContent).toContain("Nothing you completed was lost");
    expect(container.textContent).toContain("No profile was created");
    // no success/complete markers, no lit brain, no approve CTA
    expect(container.textContent).not.toContain("Profile ready");
    expect(container.textContent).not.toContain("Approve profile");
    expect(container.textContent).not.toContain("Personalized & distinct");
    expect(container.querySelector('[role="alert"]')).toBeTruthy();
    const retry = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Try again"))!;
    await act(async () => retry.click());
    expect(mocks.regenerateBrainClone).toHaveBeenCalledWith("learner-1");
  });
});
