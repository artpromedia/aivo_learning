// @vitest-environment jsdom
/**
 * FX02: the completion overlay renders the BX04 server award (rewards echo)
 * and the level-up moment; with no echo it renders no reward numbers.
 */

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

import { CompleteOverlay } from "./CompleteOverlay";

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F3EEFE",
  border: "#DDD1F5",
  promise: "",
  shell: "Math workspace",
};

const baseSummary: SessionSummary = {
  learnerId: "l1",
  learner: "Maya",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "math",
  lesson: "Equivalent fractions",
  skillCode: "3.NF.d",
  completed: true,
  date: "2026-09-20",
  mins: 12,
  hintsUsed: 1,
  breaks: 0,
  stars: 3,
  masteryFrom: 40,
  masteryTo: 55,
  confidence: {},
  flagsUsed: [],
  supportsActive: [],
  nextUp: "Comparing fractions",
  homeworkTie: null,
};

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

describe("CompleteOverlay — BX04 rewards (FX02)", () => {
  it("renders the server's XP and level, and no level-up without one", () => {
    render(
      <CompleteOverlay
        summary={baseSummary}
        tutor={tutor}
        quietCelebration={false}
        rewards={{ xpAwarded: 18, level: 4, levelUp: null, newBadges: [] }}
      />,
    );
    const box = document.querySelector('[data-testid="complete-rewards"]');
    expect(box?.textContent).toContain("+18 XP");
    expect(box?.textContent).toContain("Level 4");
    expect(document.querySelector('[data-testid="complete-level-up"]')).toBeNull();
  });

  it("celebrates a level-up and lists new badges", () => {
    render(
      <CompleteOverlay
        summary={baseSummary}
        tutor={tutor}
        quietCelebration={false}
        rewards={{ xpAwarded: 25, level: 5, levelUp: { from: 4, to: 5 }, newBadges: ["first_steps", "streak_3"] }}
      />,
    );
    const up = document.querySelector('[data-testid="complete-level-up"]');
    expect(up?.getAttribute("role")).toBe("status");
    expect(up?.textContent).toContain("You reached level 5!");
    expect(document.querySelector('[data-testid="complete-rewards-badges"]')).not.toBeNull();
  });

  it("shows no reward numbers when the echo is absent (never a guessed award)", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration={false} />);
    expect(document.querySelector('[data-testid="complete-rewards"]')).toBeNull();
    expect(document.body.textContent).not.toMatch(/\+\d+ XP/);
    expect(document.querySelector('[data-testid="complete-rewards-pending"]')?.textContent).toBe("Rewards are not confirmed yet.");
    expect(document.body.textContent).toContain("Rewards are for effort, not a score.");
  });
});
