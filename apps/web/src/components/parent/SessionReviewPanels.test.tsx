// @vitest-environment jsdom
/**
 * Spec 4 — session-review panels (Design: AIVO Parent Educator Review).
 *
 *   • TutorActionsTimeline renders ONE row per API action and the rendered
 *     count equals the API row count (the design's count assertion);
 *   • "Because: …" renders ONLY when the row carries a stored rationale —
 *     a missing why renders NO because-line, never an invented one;
 *   • the tool-unavailability strip appears iff a fallback marker exists,
 *     leads with learner impact, and never names a provider;
 *   • quiet codes (unconfigured topology / no agent session) render NOTHING;
 *     a real failure says so and offers retry;
 *   • EvidencePanel caps at 5 rows; ScaffoldsPanel / IndependentVsSupported /
 *     Provenance render only from present summary fields.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SessionSummary } from "@aivo/lesson-shell";
import type { Result } from "@/lib/contracts/types";
import type { TutorSessionActions, TutorSessionEvidence } from "@/lib/api/tutor-session-review";
import enMessages from "../../../messages/en.json";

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

const listTutorSessionActions = vi.fn<() => Promise<Result<TutorSessionActions>>>();
const listTutorSessionEvidence = vi.fn<() => Promise<Result<TutorSessionEvidence>>>();
vi.mock("@/lib/api/tutor-session-review", async () => {
  const real = await vi.importActual<typeof import("@/lib/api/tutor-session-review")>(
    "@/lib/api/tutor-session-review",
  );
  return {
    ...real,
    listTutorSessionActions: () => listTutorSessionActions(),
    listTutorSessionEvidence: () => listTutorSessionEvidence(),
  };
});

import {
  EvidencePanel,
  IndependentVsSupportedPanel,
  ProvenancePanel,
  ScaffoldsPanel,
  TutorActionsTimeline,
} from "./SessionReviewPanels";

const ACTIONS: TutorSessionActions = {
  sessionId: "sess-1",
  tutorKey: "nova",
  profileVersion: "1.2.0",
  servedTier: "deterministic",
  count: 3,
  actions: [
    { seq: 1, kind: "insert_scaffold", what: "Count up from 3.", why: "Two misses on the same idea.", at: "2026-08-10T15:02:00.000Z", tier: "full", fallback: false },
    { seq: 2, kind: "offer_break", what: "2 min", at: "2026-08-10T15:06:00.000Z", tier: "checkpoint", fallback: false },
    { seq: 3, kind: "fallback", what: "", at: "2026-08-10T15:09:00.000Z", tier: "deterministic", fallback: true },
  ],
};

function okActions(data: TutorSessionActions): Result<TutorSessionActions> {
  return { status: "success", data };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listTutorSessionActions.mockReset();
  listTutorSessionEvidence.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(el));
}

const text = () => container!.textContent ?? "";

describe("TutorActionsTimeline", () => {
  it("renders one row per API action — rendered count equals API rows", async () => {
    listTutorSessionActions.mockResolvedValue(okActions(ACTIONS));
    await render(<TutorActionsTimeline sessionId="sess-1" tutorName="Nova" />);

    expect(text()).toContain("What Nova did, and why");
    const rows = container!.querySelectorAll("[data-timeline-row]");
    expect(rows.length).toBe(ACTIONS.actions.length);
    expect(text()).toContain(`Decisions this session: ${ACTIONS.actions.length}`);
    // Row content: label + what.
    expect(text()).toContain("Added a support step — Count up from 3.");
    expect(text()).toContain("Offered a break — 2 min");
    expect(text()).toContain("Used a standard teaching step");
  });

  it("renders Because: ONLY for rows with a stored rationale", async () => {
    listTutorSessionActions.mockResolvedValue(okActions(ACTIONS));
    await render(<TutorActionsTimeline sessionId="sess-1" tutorName="Nova" />);
    const becauses = text().match(/Because:/g) ?? [];
    expect(becauses.length).toBe(1); // only seq 1 stored a rationale
    expect(text()).toContain("Because: Two misses on the same idea.");
  });

  it("raises the tool-unavailability strip from fallback markers — learner impact first, no provider names", async () => {
    listTutorSessionActions.mockResolvedValue(okActions(ACTIONS));
    await render(<TutorActionsTimeline sessionId="sess-1" tutorName="Nova" />);
    const strip = container!.querySelector('[data-testid="unavailability-strip"]');
    expect(strip).toBeTruthy();
    const stripText = strip!.textContent ?? "";
    // Learner impact first: the body LEADS with what kept working.
    expect(stripText).toContain("The lesson kept going with Nova's standard teaching steps");
    expect(stripText).not.toMatch(/openai|anthropic|claude|gpt|gemini|model/i);
  });

  it("renders NO strip when no row carries a fallback marker", async () => {
    listTutorSessionActions.mockResolvedValue(
      okActions({ ...ACTIONS, actions: ACTIONS.actions.slice(0, 2), count: 2 }),
    );
    await render(<TutorActionsTimeline sessionId="sess-1" tutorName="Nova" />);
    expect(container!.querySelector('[data-testid="unavailability-strip"]')).toBeNull();
  });

  it("renders NOTHING on quiet codes (unwired topology / no agent session)", async () => {
    for (const code of ["SERVICE_UNCONFIGURED", "SVC_503", "SVC_404", "NOT_FOUND"]) {
      listTutorSessionActions.mockResolvedValue({ status: "error", error: { code, message: "x" } });
      await render(<TutorActionsTimeline sessionId="sess-1" tutorName="Nova" />);
      expect(container!.innerHTML).toBe("");
    }
  });

  it("says so honestly (with retry) on a real failure", async () => {
    listTutorSessionActions.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "boom" } });
    await render(<TutorActionsTimeline sessionId="sess-1" tutorName="Nova" />);
    expect(text()).toContain("We couldn't load the tutor's decisions for this session.");
    expect(container!.querySelector("button")).toBeTruthy();
  });
});

describe("EvidencePanel", () => {
  it("renders at most 5 evidence rows with skill tag + date", async () => {
    listTutorSessionEvidence.mockResolvedValue({
      status: "success",
      data: {
        sessionId: "sess-1",
        count: 6,
        evidence: Array.from({ length: 6 }, (_, i) => ({
          id: `ev-${i}`,
          skill: "ccss.3.oa.a.1",
          kind: "worked_example",
          text: `Note ${i}`,
          at: "2026-08-10T15:03:00.000Z",
        })),
      },
    });
    await render(<EvidencePanel sessionId="sess-1" />);
    expect(text()).toContain("Work the tutor saved as evidence");
    expect(text()).toContain("Up to 5 examples are saved per session.");
    expect(container!.querySelectorAll("li").length).toBe(5);
    expect(text()).toContain("ccss.3.oa.a.1");
  });

  it("renders nothing when there is no evidence or the surface is quiet", async () => {
    listTutorSessionEvidence.mockResolvedValue({
      status: "success",
      data: { sessionId: "sess-1", count: 0, evidence: [] },
    });
    await render(<EvidencePanel sessionId="sess-1" />);
    expect(container!.innerHTML).toBe("");

    listTutorSessionEvidence.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "x" } });
    await render(<EvidencePanel sessionId="sess-1" />);
    expect(container!.innerHTML).toBe("");
  });
});

function summaryWith(overrides: Partial<SessionSummary>): SessionSummary {
  return {
    learnerId: "l1",
    learner: "Maya",
    tutorSlug: "nova",
    tutorName: "Nova",
    subject: "Math",
    lesson: "Fractions",
    skillCode: "3.NF.2",
    completed: true,
    date: "2026-08-10T15:00:00.000Z",
    mins: 18,
    hintsUsed: 2,
    breaks: 1,
    stars: 3,
    masteryFrom: 40,
    masteryTo: 55,
    confidence: {},
    flagsUsed: [],
    supportsActive: [],
    nextUp: "Next",
    homeworkTie: null,
    ...overrides,
  } as SessionSummary;
}

describe("summary-driven panels", () => {
  it("ScaffoldsPanel: absent field → absent panel; present → per-session counts honestly labeled", async () => {
    await render(<ScaffoldsPanel summary={summaryWith({})} />);
    expect(container!.innerHTML).toBe("");

    await render(
      <ScaffoldsPanel
        summary={summaryWith({ scaffoldsUsed: [{ name: "hint", count: 4 }, { name: "custom_tool", count: 1 }] })}
      />,
    );
    expect(text()).toContain("Supports used");
    expect(text()).toContain("Hints × 4");
    expect(text()).toContain("custom_tool × 1"); // unknown keys render verbatim, never invented labels
    expect(text()).toContain("Counts are from this session only.");
    // No fabricated cross-week fading claim.
    expect(text()).not.toMatch(/last week/i);
  });

  it("IndependentVsSupportedPanel: growing vocabulary, never mastery credit", async () => {
    await render(<IndependentVsSupportedPanel summary={summaryWith({})} />);
    expect(container!.innerHTML).toBe("");

    await render(<IndependentVsSupportedPanel summary={summaryWith({ independent: { solo: 4, supported: 2 } })} />);
    expect(text()).toContain("On their own");
    expect(text()).toContain("With support");
    expect(text()).toContain("still growing toward independence");
    expect(text()).toContain("isn't counted as mastered");
  });

  it("ProvenancePanel: renders only present fields; maps the served tier; no provider names", async () => {
    await render(<ProvenancePanel summary={summaryWith({})} />);
    expect(container!.innerHTML).toBe("");

    await render(
      <ProvenancePanel
        summary={summaryWith({ templateId: "nova.comparing-fractions.v1", profileVersion: "1.2.0", servedTier: "deterministic" })}
      />,
    );
    expect(text()).toContain("Where this lesson came from");
    expect(text()).toContain("nova.comparing-fractions.v1");
    expect(text()).toContain("1.2.0");
    expect(text()).toContain("Standard lesson steps");
    expect(text()).not.toMatch(/openai|anthropic|claude|gpt|gemini/i);
  });
});
