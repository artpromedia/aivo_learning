// @vitest-environment jsdom
/**
 * RT D1 S3 — completion honesty in CompleteOverlay. Pins:
 *
 *  1. the scored treatment ("Checked by Aivo" + the independent split)
 *     renders ONLY from the server-derived `summary.independent` — absent
 *     means silence, never a fabricated scored card;
 *  2. supported work is never presented as solo: the line carries the
 *     server's own solo count over the graded total;
 *  3. the sync footer is the honest outbox tail — a polite live region for
 *     "syncing"/"offline", NOTHING for "synced" or an unknowing caller;
 *  4. mandatory-copy rule 7: the completion screen never says "mastered".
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
  act(() => root!.render(<React.StrictMode>{ui}</React.StrictMode>));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("CompleteOverlay — scored vs unscored honesty", () => {
  it("renders the checked chip + independent split only from scored server evidence", () => {
    render(
      <CompleteOverlay
        summary={{ ...baseSummary, scored: true, independent: { solo: 8, supported: 2 } }}
        tutor={tutor}
        quietCelebration
      />,
    );
    const line = host!.querySelector('[data-testid="complete-independent"]');
    expect(line?.textContent).toBe("8 of 10 answered on your own");
    expect(host!.textContent).toContain("Checked by Aivo");
    expect(host!.querySelector('[role="progressbar"]')).toBeNull();
    expect(host!.textContent).not.toContain("%");
    expect(host!.textContent).toContain("We'll check back later to see if it stuck.");
  });

  it("says NOTHING scored when the summary carries no independent split", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration />);
    expect(host!.querySelector('[data-testid="complete-independent"]')).toBeNull();
    expect(host!.textContent).not.toContain("Checked by Aivo");
  });

  it("renders no score split or estimate for an unscored completion", () => {
    render(
      <CompleteOverlay
        summary={{ ...baseSummary, scored: false, independent: { solo: 3, supported: 1 } }}
        tutor={tutor}
        quietCelebration
      />,
    );
    const card = host!.querySelector('[data-testid="complete-unscored"]');
    expect(card?.textContent).toContain("Not scored");
    expect(card?.textContent).toContain("doesn't change what you practice next");
    expect(host!.textContent).not.toContain("Checked by Aivo");
    expect(host!.querySelector('[data-testid="complete-independent"]')).toBeNull();
    expect(host!.querySelector('[role="progressbar"]')).toBeNull();
    expect(host!.textContent).not.toContain("%");
  });

  it("a legacy summary without the scored field renders NEITHER claim", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration />);
    expect(host!.querySelector('[data-testid="complete-unscored"]')).toBeNull();
    expect(host!.querySelector('[data-testid="complete-independent"]')).toBeNull();
  });

  it("shows the review-later line only for completed sessions", () => {
    render(<CompleteOverlay summary={{ ...baseSummary, completed: false }} tutor={tutor} quietCelebration />);
    expect(host!.querySelector('[data-testid="complete-review-later"]')).toBeNull();
  });

  it("links to the named session review when its durable session id is known", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration sessionId="session 42" />);
    expect(host!.querySelector<HTMLAnchorElement>('[data-testid="lesson-complete-next"]')?.getAttribute("href"))
      .toBe("/learner/lessons/session%2042");
  });

  it("hides the review action when there is no durable session id", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration />);
    expect(host!.querySelector('[data-testid="lesson-complete-next"]')).toBeNull();
    expect(host!.querySelector('[data-testid="lesson-complete-done"]')).not.toBeNull();
  });

  it("scored === true with the split renders the checked card and no unscored card", () => {
    render(
      <CompleteOverlay
        summary={{ ...baseSummary, scored: true, independent: { solo: 3, supported: 1 } }}
        tutor={tutor}
        quietCelebration
      />,
    );
    expect(host!.querySelector('[data-testid="complete-unscored"]')).toBeNull();
    expect(host!.textContent).toContain("Checked by Aivo");
  });

  it("never says 'mastered' (mandatory copy rule 7)", () => {
    render(
      <CompleteOverlay
        summary={{ ...baseSummary, independent: { solo: 10, supported: 0 } }}
        tutor={tutor}
        quietCelebration
        syncState="syncing"
      />,
    );
    expect(host!.textContent!.toLowerCase()).not.toContain("mastered");
  });
});

describe("CompleteOverlay — sync footer honesty", () => {
  it("syncing renders the polite saved-still-syncing live region", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration syncState="syncing" />);
    const footer = host!.querySelector('[data-testid="complete-sync-footer"]');
    expect(footer).not.toBeNull();
    expect(footer!.getAttribute("role")).toBe("status");
    expect(footer!.textContent).toContain("Results saved · still syncing");
    expect(footer!.textContent).toContain("nothing is lost");
  });

  it("offline renders the saved-here variant", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration syncState="offline" />);
    const footer = host!.querySelector('[data-testid="complete-sync-footer"]');
    expect(footer!.textContent).toContain("sync when you're back online");
  });

  it("synced or unknown renders NO footer — silence, never a fabricated claim", () => {
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration syncState="synced" />);
    expect(host!.querySelector('[data-testid="complete-sync-footer"]')).toBeNull();
    act(() => root!.unmount());
    host!.remove();
    render(<CompleteOverlay summary={baseSummary} tutor={tutor} quietCelebration />);
    expect(host!.querySelector('[data-testid="complete-sync-footer"]')).toBeNull();
  });
});
