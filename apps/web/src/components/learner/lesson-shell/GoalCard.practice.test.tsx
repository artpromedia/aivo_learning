// @vitest-environment jsdom
/**
 * B23 (coverage-reality gap 1) — the goal card's truthfulness rules:
 *
 *  1. kind "practice" renders the SERVED lesson's own goal under the
 *     Practice label ("Practice: {title}") with the one-line practice note,
 *     and does NOT render the "Today's goal" framing;
 *  2. kind "objective" (bound serve) renders the real "Today's goal" label
 *     and the objective verbatim;
 *  3. an absent kind (older payloads) renders the legacy single goal line.
 *
 * Copy is the REAL en.json catalog, pinned end to end.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LessonGoal, TutorShellIdentity } from "@aivo/lesson-shell";
import { GoalCard } from "./GoalCard";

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
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replace(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "",
  shell: "Math workspace",
};

let root: Root | null = null;
let host: HTMLElement | null = null;

function mount(goal: LessonGoal | null) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(<GoalCard goal={goal} tutor={tutor} />);
  });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("GoalCard practice labelling", () => {
  it("practice: the served lesson's own goal under the Practice label plus the note; no 'Today's goal' framing", () => {
    mount({ goal: "Fit a line to two points.", warmUp: null, role: "unbound", supports: [], kind: "practice" });
    const text = host!.textContent ?? "";
    expect(text).toContain("Practice: Fit a line to two points.");
    expect(text).toContain("This practice builds skills for your grade.");
    expect(text).not.toContain("Today's goal");
    expect(host!.querySelector('[data-testid="lesson-goal-practice"]')).toBeTruthy();
  });

  it("objective: the real 'Today's goal' label and the objective verbatim, no practice note", () => {
    mount({ goal: "Find and verify inverse functions", warmUp: null, role: "target", supports: ["read_aloud"], kind: "objective" });
    const text = host!.textContent ?? "";
    expect(text).toContain("Today's goal");
    expect(text).toContain("Find and verify inverse functions");
    expect(text).not.toContain("This practice builds skills for your grade.");
    expect(host!.querySelector('[data-testid="lesson-goal-practice"]')).toBeNull();
  });

  it("older payloads without kind render the legacy goal line", () => {
    mount({ goal: "Compare two fractions", warmUp: null, role: null, supports: [] });
    const text = host!.textContent ?? "";
    expect(text).toContain("Today's goal");
    expect(text).toContain("Compare two fractions");
  });

  it("renders nothing without a goal", () => {
    mount(null);
    expect(host!.textContent).toBe("");
  });
});
