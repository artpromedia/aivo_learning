// @vitest-environment jsdom
/**
 * W5 §6.13 — student participation composes within EXACTLY the
 * eligible-student read authority:
 *   1. The screen runs on the family-overview read (the one canonical read
 *      a `self` relationship reaches) — goals with worded progress and
 *      meetings render from it.
 *   2. The deeper plan/version read is attempted; on today's staff-only
 *      denial the strengths/helps/voice sections render an HONEST
 *      not-available state — never fabricated content.
 *   3. NOTHING the student can't really do is shown: no send/record/edit
 *      affordances exist anywhere (no server route accepts them).
 *   4. Learner voice, when readable, renders VERBATIM.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview } from "@/lib/api/iepCanonical";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children),
}));

const getCanonicalFamilyOverview = vi.fn();
const listLearnerPlans = vi.fn();
const getVersion = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    getVersion: (...a: unknown[]) => getVersion(...a),
  };
});

import { StudentPlan } from "./StudentPlan";

const L1 = "11111111-1111-1111-1111-111111111111";

const OVERVIEW: CanonicalFamilyOverview = {
  learnerId: L1,
  learnerName: "Noah Rivera",
  version: { id: "v1", versionNumber: 3, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [
    {
      id: "g1",
      statement: "Read technical instructions independently",
      domain: "reading",
      progress: "making steady progress toward the goal",
    },
  ],
  consentsPending: [],
  notices: [],
  meetings: [{ id: "m1", planId: "p1", meetingType: "annual_review", status: "scheduled", agreedTime: "2026-09-03T15:30:00.000Z", purpose: "Annual review" }],
};

const DENIED = { status: "error", error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" } };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
  listLearnerPlans.mockResolvedValue(DENIED);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  await act(async () => {
    root.render(<StudentPlan learnerId={L1} />);
  });
}

describe("StudentPlan", () => {
  it("renders goals (worded progress) and meetings from the self-readable overview", async () => {
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("My plan — Noah Rivera");
    expect(text).toContain("Read technical instructions independently");
    // The server's worded progress, never a bare number.
    expect(text).toContain("making steady progress toward the goal");
    expect(text).toContain("Annual review");
    expect(getCanonicalFamilyOverview).toHaveBeenCalledWith(L1);
  });

  it("renders the honest not-available state when the deeper read is staff-only denied — and never fabricates", async () => {
    await render();
    const text = container.textContent ?? "";
    // Sections exist and say why they're empty.
    expect(text).toContain("My strengths");
    expect(text).toContain("What helps me learn");
    expect(text).toContain("My voice — in my own words");
    expect(text).toContain("this part of the plan record currently answers only school staff");
    // The denied plans read stopped the chain — no blind version fetch.
    expect(getVersion).not.toHaveBeenCalled();
  });

  it("shows NO write affordances — nothing the student can't really do", async () => {
    await render();
    // No free-text entry of any kind (the prototype's editable voice box has
    // no server route, so it does not exist here).
    expect(container.querySelectorAll("textarea, input, [contenteditable='true']")).toHaveLength(0);
    // No send/record buttons; the only button-shaped things are links.
    const buttons = Array.from(container.querySelectorAll("button"));
    expect(buttons.filter((b) => /send|record/i.test(b.textContent ?? ""))).toHaveLength(0);
  });

  it("renders learner voice VERBATIM when the deeper read is available", async () => {
    const VOICE = "I want to try the culinary program at the tech center next year. Tests stress me out way less in the morning.";
    listLearnerPlans.mockResolvedValue({
      status: "success",
      data: [{ id: "p1", learnerId: L1, lifecycleState: "active", activeVersionId: "v1", effectiveStart: null, effectiveEnd: null, annualReviewDue: null, reevaluationDue: null, rightsTransferredAt: null }],
    });
    getVersion.mockResolvedValue({
      status: "success",
      data: {
        id: "v1",
        planId: "p1",
        versionNumber: 3,
        state: "active",
        reason: "annual_review",
        effectiveStart: null,
        effectiveEnd: null,
        activatedAt: null,
        supersededAt: null,
        amendmentOfVersionId: null,
        contentHash: "h",
        content: {
          goals: [],
          servicePrescriptions: [],
          transitionPlans: [{ learnerVoiceText: VOICE, learnerVoiceRecordedAt: "2026-05-01T00:00:00.000Z" }],
          presentLevels: [{ strengths: ["Great memory for steps", "Calm with younger kids"] }],
          accommodations: [{ title: "Morning test slots" }],
          supplementaryAids: [{ description: "Written instructions to re-read" }],
        },
      },
    });
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain(VOICE);
    expect(text).toContain("Great memory for steps");
    expect(text).toContain("Morning test slots");
    expect(text).toContain("Written instructions to re-read");
    // Still no way to edit or send anything.
    expect(container.querySelectorAll("textarea, input, [contenteditable='true']")).toHaveLength(0);
  });
});
