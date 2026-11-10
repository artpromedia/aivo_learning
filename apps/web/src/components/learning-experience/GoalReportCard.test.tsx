// @vitest-environment jsdom
/** GoalReportCard — one honest status per goal, assigned goals first. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const api = vi.hoisted(() => ({ getProjectGoalReport: vi.fn() }));
vi.mock("@/lib/api/learning-experience/projects", () => api);
import { GoalReportCard } from "./GoalReportCard";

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
      (t as any).has = (key: string) => typeof resolve([...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      return t;
    },
  };
});


let root: Root | null = null;
let host: HTMLElement;
async function mount(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});
const button = (label: string) => Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim().startsWith(label)) as HTMLButtonElement;
const click = async (el: HTMLElement) => act(async () => el.click());

describe("GoalReportCard", () => {
  it("renders each goal's own status and the not-counted reviews", async () => {
    api.getProjectGoalReport.mockResolvedValue({
      status: "success",
      data: {
        projectId: "p1", projectStatus: "completed", note: "", masteryWritten: false,
        goals: [
          { ref: "math.x", subjectKey: "math", label: "Growing patterns", role: "assigned", status: "partially_met", evidence: [], notEligible: [] },
          { ref: "sci.y", subjectKey: "science", label: "Plant cells", role: "project", status: "not_assessed", evidence: [], notEligible: [{ criterionKey: "c", reasons: ["rubric_not_reviewed"] }] },
        ],
      },
    });
    await mount(<GoalReportCard projectId="p1" />);
    const items = Array.from(host.querySelectorAll("[data-goal]"));
    expect(items.map((i) => i.getAttribute("data-status"))).toEqual(["partially_met", "not_assessed"]);
    expect(items[0]!.textContent).toContain("Partly there");
    expect(items[0]!.textContent).toContain("Assigned goal");
    expect(items[1]!.textContent).toContain("isn't counted yet"); // ICU plural is evaluated by real next-intl, not this mock
    expect(host.textContent).toContain("Finishing the project doesn't mean every goal is met.");
  });
});
