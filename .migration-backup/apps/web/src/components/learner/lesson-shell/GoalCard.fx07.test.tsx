// @vitest-environment jsdom
/** FX07: the goal card's class line follows the server binding + class-plan source. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LessonGoal, TutorShellIdentity } from "@aivo/lesson-shell";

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

import { GoalCard } from "./GoalCard";

const tutor: TutorShellIdentity = {
  slug: "nova", name: "Nova", emoji: "✨", subject: "Math", color: "#4C1D95", tint: "#EDE9FE", border: "#C4B5FD", promise: "", shell: "",
};
const goalOf = (o: Partial<LessonGoal>): LessonGoal => ({ goal: "Compare fractions", warmUp: null, role: null, supports: [], ...o });

let root: Root | null = null;
let host: HTMLElement;
async function render(goal: LessonGoal, curriculumSource: string | null) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<GoalCard goal={goal} tutor={tutor} curriculumSource={curriculumSource} />));
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});
const classLine = () => host.querySelector('[data-testid="lesson-goal-class"]');

describe("GoalCard FX07", () => {
  it("target serve from a class plan: From your class this week", async () => {
    await render(goalOf({ kind: "objective", role: "target" }), "teacher_uploaded_plan");
    expect(classLine()?.textContent).toBe("From your class this week");
  });

  it("bridge serve: Getting ready for your class topic", async () => {
    await render(goalOf({ kind: "objective", role: "bridge" }), "district_curriculum");
    expect(classLine()?.textContent).toBe("Getting ready for your class topic");
  });

  it("unbound / practice serve from a class plan makes no class claim", async () => {
    await render(goalOf({ kind: "practice", role: "unbound" }), "teacher_uploaded_plan");
    expect(classLine()).toBeNull();
    expect(host.textContent).not.toContain("From your class");
  });

  it("bound serve without a class-plan source makes no class claim", async () => {
    await render(goalOf({ kind: "objective", role: "target" }), "jurisdictional_curriculum");
    expect(classLine()).toBeNull();
  });
});
