// @vitest-environment jsdom
/** FX02: level chip states and the path map trail from a fixture. */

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

import { LevelChip } from "../LevelChip";
import { PathMapView } from "../PathMapClient";
import { buildPathTrail } from "@/lib/levels/pathTrail";

vi.mock("@/lib/api", () => ({ getLearnerLevels: vi.fn() }));

const base = { tutorSlug: "nova", subjectKey: "math", gradeBand: "Grade 5", skillsMastered: 6, skillsToGrade: 18, caughtUp: false };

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

describe("LevelChip — four states (FX02)", () => {
  it("level + path meter", () => {
    render(<LevelChip level={{ ...base, deliveryBand: "Grade 3" }} />);
    const chip = document.querySelector('[data-testid="level-chip-nova"]')!;
    expect(chip.getAttribute("data-state")).toBe("level");
    expect(chip.textContent).toContain("Level 3");
    expect(chip.querySelector('[role="img"]')?.getAttribute("aria-label")).toContain("25%");
    expect(chip.textContent).not.toMatch(/below/i);
  });
  it("caught up", () => {
    render(<LevelChip level={{ ...base, deliveryBand: "Grade 5", skillsToGrade: 0, caughtUp: true }} />);
    const chip = document.querySelector('[data-testid="level-chip-nova"]')!;
    expect(chip.getAttribute("data-state")).toBe("caughtUp");
    expect(chip.textContent).toContain("Caught up!");
  });
  it("finding your level (no delivery band)", () => {
    render(<LevelChip level={{ ...base, deliveryBand: null, skillsToGrade: null }} />);
    const chip = document.querySelector('[data-testid="level-chip-nova"]')!;
    expect(chip.getAttribute("data-state")).toBe("finding");
    expect(chip.querySelector('[role="img"]')).toBeNull();
  });
  it("level without a server count renders no meter", () => {
    render(<LevelChip level={{ ...base, deliveryBand: "Grade 2", skillsToGrade: null }} />);
    expect(document.querySelector('[data-testid="level-chip-nova"] [role="img"]')).toBeNull();
  });
});

describe("PathMapView (FX02)", () => {
  it("renders earlier / current / next from a fixture", () => {
    render(<PathMapView tutorName="Nova" nodes={buildPathTrail("Grade 3", "Grade 5")} caughtUp={false} status="ready" />);
    expect(document.querySelector('[data-testid="path-node-2"]')?.getAttribute("data-state")).toBe("earlier");
    const current = document.querySelector('[data-testid="path-node-3"]')!;
    expect(current.getAttribute("data-state")).toBe("current");
    expect(current.getAttribute("aria-current")).toBe("step");
    expect(document.querySelector('[data-testid="path-node-5"]')?.getAttribute("data-state")).toBe("next");
  });
  it("says so when the read fails, and is empty with no level", () => {
    render(<PathMapView tutorName="Nova" nodes={[]} caughtUp={false} status="unavailable" />);
    expect(document.querySelector('[data-testid="path-unavailable"]')).not.toBeNull();
  });
  it("keeps the same skill ID separate across its subjects", () => {
    render(<PathMapView tutorName="Sage" nodes={[]} caughtUp={false} status="ready" progress={{
      partial: false, skills: [
        { skillId: "claims", label: "Find a claim", subject: "reading", state: "demonstrated" },
        { skillId: "claims", label: "Write a claim", subject: "writing", state: "emerging" },
      ],
    }} />);
    const rows = document.querySelectorAll('[data-testid="learner-skill-progress"] li');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain("Demonstrated");
    expect(rows[1]?.textContent).toContain("Emerging");
  });
});
