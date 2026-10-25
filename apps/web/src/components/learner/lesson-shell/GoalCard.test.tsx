// @vitest-environment jsdom
/**
 * B23/C1 — the goal card is honest about what it names.
 *
 * kind "objective" (servedRole target/bridge) renders the goal verbatim —
 * the served lesson actually teaches it. kind "practice" (unbound serve)
 * renders the SERVED lesson's own goal under the Practice label plus the
 * one-line note; the planner objective never renders above a lesson that
 * teaches something else. Absent kind = legacy payload = objective render.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LessonGoal, TutorShellIdentity } from "@aivo/lesson-shell";
import { GoalCard } from "./GoalCard";
import { openTopicGoal } from "@/lib/lesson-shell/openTopicGoal";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => "en",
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

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "✨",
  subject: "Math",
  color: "#4C1D95",
  tint: "#EDE9FE",
  border: "#C4B5FD",
  promise: "",
  shell: "",
};

function goalOf(overrides: Partial<LessonGoal>): LessonGoal {
  return { goal: "Find and verify inverse functions", warmUp: null, role: null, supports: [], ...overrides };
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(goal: LessonGoal | null) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(<GoalCard goal={goal} tutor={tutor} />);
  });
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("GoalCard (B23/C1)", () => {
  it("renders an objective goal verbatim with no practice label", () => {
    const el = render(goalOf({ kind: "objective", role: "target" }));
    expect(el.textContent).toContain("Find and verify inverse functions");
    expect(el.querySelector('[data-testid="lesson-goal-practice"]')).toBeNull();
    expect(el.querySelector('[data-testid="lesson-goal-practice-note"]')).toBeNull();
  });

  it("renders a practice serve as Practice: {served lesson goal} plus the note", () => {
    const el = render(goalOf({ kind: "practice", role: "unbound", goal: "Compare two fractions using >, < or =." }));
    const heading = el.querySelector('[data-testid="lesson-goal-practice"]');
    expect(heading?.textContent).toBe("Practice: Compare two fractions using >, < or =.");
    const note = el.querySelector('[data-testid="lesson-goal-practice-note"]');
    expect(note?.textContent).toBe("This practice builds skills for your grade.");
  });

  it("treats a legacy payload without kind as an objective render", () => {
    const el = render(goalOf({}));
    expect(el.textContent).toContain("Find and verify inverse functions");
    expect(el.querySelector('[data-testid="lesson-goal-practice"]')).toBeNull();
  });

  it("renders nothing without a goal", () => {
    const el = render(null);
    expect(el.querySelector('[data-testid="lesson-goal-card"]')).toBeNull();
  });
});

describe("FX04 open topic goal", () => {
  it("renders a practice goal on the topic even when prepare sent no lessonGoal", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const r = createRoot(host);
    act(() => r.render(<GoalCard goal={openTopicGoal(null, "A lesson on volcanoes")} tutor={tutor} />));
    expect(host.textContent).toContain("A lesson on volcanoes");
    act(() => r.unmount());
    host.remove();
  });
});
