// @vitest-environment jsdom
/**
 * AgentStatusLine + AgentSayBubble (design: AIVO Learner Shell spec §2 —
 * typed action states). Locks the honesty rules a client could break:
 *
 *  1. an APPLIED action renders its one approved status sentence (real
 *     en.json copy — the catalog is pinned verbatim against the
 *     @aivo/lesson-shell canonical strings);
 *  2. the sentence clears after ~4s; never a spinner;
 *  3. nothing renders for no-status input (null) — a refused action can
 *     never be announced because the hook never sets agentStatus for one;
 *  4. `say` renders NO status sentence — the full utterance renders in
 *     AgentSayBubble under the "{tutor} says:" prefix, complete text,
 *     reachable in tab order, never focus-stealing.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import fs from "node:fs";
import path from "node:path";
import {
  AGENT_ACTION_STATUS_EN,
  AGENT_ACTION_STATUS_KEYS,
  AGENT_STATUS_ACTION_KINDS,
  type TutorShellIdentity,
} from "@aivo/lesson-shell";
import { AgentSayBubble, AgentStatusLine } from "./AgentStatusLine";

// Real-catalog next-intl mock: learner copy in these tests is the REAL
// en.json copy, so the approved strings are pinned end to end.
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
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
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
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.useRealTimers();
});

const enAgent = (
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8")) as {
    learner: { lesson: { agent: Record<string, string> } };
  }
).learner.lesson.agent;

describe("catalog pinning", () => {
  it("en.json carries the approved status copy VERBATIM for every status-bearing kind", () => {
    for (const kind of AGENT_STATUS_ACTION_KINDS) {
      const key = AGENT_ACTION_STATUS_KEYS[kind];
      if (key === null) continue;
      expect(enAgent[key], `learner.lesson.agent.${key}`).toBe(AGENT_ACTION_STATUS_EN[kind]);
    }
  });

  it("en.json carries the confirm-dialog and say-prefix strings", () => {
    expect(enAgent.sayPrefix).toBe("{tutor} says:");
    expect(enAgent.breakOfferTitle).toBe("Want a quick break?");
    expect(enAgent.breakOfferYes).toBe("Yes, break");
    expect(enAgent.breakOfferKeep).toBe("Keep going");
    expect(enAgent.endEarlyTitle).toBe("Finish for today?");
    expect(enAgent.endEarlyFinish).toBe("Finish up");
    expect(enAgent.endEarlyKeep).toBe("Keep going");
    expect(enAgent.endEarlyBody.length).toBeGreaterThan(0);
  });
});

describe("AgentStatusLine", () => {
  it("renders the approved sentence for an applied action, in a polite live region, with no spinner", () => {
    render(<AgentStatusLine status={{ kind: "advance", appliedAt: Date.now() }} />);
    const region = document.querySelector('[data-testid="agent-status-line"]')!;
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toBe("Preparing the next step");
    expect(document.querySelector(".animate-spin")).toBeNull();
    expect(document.querySelector('[role="progressbar"]')).toBeNull();
  });

  it("clears the sentence after ~4s (no lingering status)", () => {
    vi.useFakeTimers();
    render(<AgentStatusLine status={{ kind: "remediate", appliedAt: Date.now() }} />);
    expect(document.body.textContent).toContain("Finding another way to explain it");
    act(() => {
      vi.advanceTimersByTime(4100);
    });
    expect(document.body.textContent).not.toContain("Finding another way to explain it");
    // The live region itself stays mounted for future announcements.
    expect(document.querySelector('[data-testid="agent-status-line"]')).not.toBeNull();
  });

  it("renders nothing when there is no applied action (null status)", () => {
    render(<AgentStatusLine status={null} />);
    expect(document.querySelector('[data-testid="agent-status-line"]')!.textContent).toBe("");
  });

  it("renders nothing for `say` (the utterance itself is the status) or unknown kinds", () => {
    render(
      <>
        <AgentStatusLine status={{ kind: "say", appliedAt: Date.now() }} />
        <AgentStatusLine status={{ kind: "not_a_real_action", appliedAt: Date.now() }} />
      </>,
    );
    const regions = document.querySelectorAll('[data-testid="agent-status-line"]');
    for (const region of regions) expect(region.textContent).toBe("");
  });

  it("shows the offer title as the offer_break status (the same approved sentence the dialog uses)", () => {
    render(<AgentStatusLine status={{ kind: "offer_break", appliedAt: Date.now() }} />);
    expect(document.body.textContent).toContain("Want a quick break?");
  });
});

describe("AgentSayBubble", () => {
  it("renders the COMPLETE utterance under the tutor-name prefix, tab-reachable, without stealing focus", () => {
    const text = "You lined the denominators up perfectly — that is exactly the move.";
    render(<AgentSayBubble text={text} tutor={tutor} />);
    const region = document.querySelector('[data-testid="agent-say-bubble"]')!;
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toContain("Nova says:");
    expect(region.textContent).toContain(text);
    const bubble = region.querySelector('[tabindex="0"]');
    expect(bubble).not.toBeNull();
    // Never steals focus: nothing inside the bubble is the active element.
    expect(region.contains(document.activeElement)).toBe(false);
  });

  it("renders nothing when there is no utterance", () => {
    render(<AgentSayBubble text={null} tutor={tutor} />);
    expect(document.querySelector('[data-testid="agent-say-bubble"]')!.textContent).toBe("");
  });
});
