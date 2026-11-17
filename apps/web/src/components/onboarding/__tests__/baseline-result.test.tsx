// @vitest-environment jsdom
/** FX01: "Here is where you start" copy per BX02 status, both audiences; BX02 probe goal. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SessionSummary, TutorShellIdentity } from "@aivo/lesson-shell";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

import { BaselineResultView } from "@/components/onboarding/BaselineResultCards";
import { GoalCard } from "@/components/learner/lesson-shell/GoalCard";
import { startingLevels } from "@/lib/baseline/startingLevels";
import type { BaselinePlacement } from "@/lib/api/baseline-new";

vi.mock("@/lib/api/baseline-new", () => ({ getBaselinePlacements: vi.fn() }));

const P = (p: Partial<BaselinePlacement>): BaselinePlacement => ({
  subjectKey: "math", tutorSlug: "nova", status: "placed", deliveryBand: "3", confidence: 0.8, itemsSeen: 6, ...p,
});
const FIXTURE: BaselinePlacement[] = [
  P({}),
  P({ subjectKey: "coding", tutorSlug: "pixel", status: "not_measured", deliveryBand: "5" }),
  P({ subjectKey: "writing", tutorSlug: "quill", status: "insufficient_items", deliveryBand: "5" }),
  P({ subjectKey: "social", tutorSlug: "harmony", status: "observation", deliveryBand: null }),
];
const text = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("BaselineResultView — learner (FX01)", () => {
  it("one card per tutor with the copy for each status, no grade comparison", () => {
    const onContinue = vi.fn();
    render(<BaselineResultView status="ready" rows={startingLevels(FIXTURE)} gradeBand="5" audience="learner" name="Ada" onContinue={onContinue} />);
    expect(text("baseline-result-nova-placed")).toContain("Nova starts you at Level 3");
    expect(text("baseline-result-pixel-not_measured")).toContain("Pixel will find your level in your first lesson");
    expect(text("baseline-result-quill-insufficient_items")).toContain("will find your level in your first lesson");
    expect(text("baseline-result-harmony-observation")).toContain("Harmony starts from what you told us");
    const all = text("baseline-result") ?? "";
    expect(all).not.toMatch(/grade \d|grade level|grade [KP]/i);
    expect(all).not.toMatch(/below/i);
    act(() => (document.querySelector('[data-testid="baseline-result-continue"]') as HTMLButtonElement).click());
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("earlyDone shows only placed subjects as levels", () => {
    render(<BaselineResultView status="ready" rows={startingLevels(FIXTURE, { earlyDone: true })} gradeBand="5" audience="learner" name="Ada" />);
    expect(text("baseline-result-nova-placed")).toContain("Level 3");
    expect(text("baseline-result-harmony-observation")).toContain("will find your level in your first lesson");
  });

  it("an unavailable read says so and never shows a level", () => {
    render(<BaselineResultView status="unavailable" rows={[]} gradeBand={null} audience="learner" name="Ada" onContinue={() => {}} />);
    expect(document.querySelector('[data-testid="baseline-result-unavailable"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="baseline-result-continue"]')).not.toBeNull();
  });
});

describe("BaselineResultView — parent / brain-review (FX01)", () => {
  it("adds the enrolled-grade line using the existing subjectLine copy", () => {
    render(<BaselineResultView status="ready" rows={startingLevels(FIXTURE)} gradeBand="Grade 5" audience="parent" name="Ada" embedded />);
    expect(text("baseline-result-nova-placed")).toContain("Working toward grade 5 — presented at a grade 3 level");
    expect(text("baseline-result-pixel-not_measured")).toContain("Working toward grade 5");
    expect(document.querySelector('[data-testid="baseline-result-continue"]')).toBeNull();
    expect(document.querySelector('[data-testid="baseline-result"]')?.outerHTML).toMatchSnapshot();
  });
});

describe("BaselineResultView — C5 distinct statuses (sufficient, provisional, deferred, insufficient reason)", () => {
  const C5_FIXTURE: BaselinePlacement[] = [
    P({ subjectKey: "math", tutorSlug: "nova", status: "sufficient", deliveryBand: "3", reason: null }),
    P({ subjectKey: "coding", tutorSlug: "pixel", status: "provisional", deliveryBand: "4", reason: "se_above_stop" }),
    P({ subjectKey: "art", tutorSlug: "muse", status: "deferred", deliveryBand: "5", reason: "deferred_by_adult" }),
    P({ subjectKey: "writing", tutorSlug: "quill", status: "insufficient_items", deliveryBand: "5", reason: "no_independent_evidence" }),
  ];

  it("learner view renders calm provisional and deferred copy without grade comparisons", () => {
    render(<BaselineResultView status="ready" rows={startingLevels(C5_FIXTURE)} gradeBand="5" audience="learner" name="Ada" />);
    expect(text("baseline-result-nova-sufficient")).toContain("Nova starts you at Level 3");
    expect(text("baseline-result-pixel-provisional")).toContain("Pixel starts you around Level 4 (early check)");
    expect(text("baseline-result-muse-deferred")).toContain("Muse starts with you today and will check your level later");
    expect(text("baseline-result-quill-insufficient_items")).toContain("will find your level in your first lesson");
    const all = text("baseline-result") ?? "";
    expect(all).not.toMatch(/grade \d|grade level|grade [KP]/i);
    expect(all).not.toMatch(/below/i);
  });

  it("parent view distinguishes sufficient, provisional, deferred, and insufficient reason", () => {
    render(<BaselineResultView status="ready" rows={startingLevels(C5_FIXTURE)} gradeBand="5" audience="parent" name="Ada" embedded />);
    expect(text("baseline-result-nova-sufficient")).toContain("Nova starts at Level 3");
    expect(text("baseline-result-pixel-provisional")).toContain("Pixel starts provisionally at Level 4 — more items needed");
    expect(text("baseline-result-muse-deferred")).toContain("Muse starts at class level for now — placement is deferred");
    expect(text("baseline-result-quill-insufficient_items")).toContain("No independent answers recorded yet");
  });
});

describe("GoalCard — BX02 placement probe", () => {
  it("labels the probe session calmly and claims no objective", () => {
    const tutor = { slug: "nova", name: "Nova", emoji: "", subject: "Math", color: "#7C3AED", tint: "#F5F3FF", border: "#DDD6FE", promise: "", shell: "" } as unknown as TutorShellIdentity;
    const goal = { goal: "Fractions", kind: "probe", warmUp: null, bridgeKind: null, plannedSessions: null, supports: [] } as unknown as Parameters<typeof GoalCard>[0]["goal"];
    render(<GoalCard goal={goal} tutor={tutor} />);
    expect(text("lesson-goal-probe")).toBe("Let's find your level in Nova");
    expect(document.body.textContent).not.toContain("Fractions");
  });
});

