// @vitest-environment jsdom
/**
 * SessionReviewClient (Design: AIVO Parent Educator Review spec §1).
 *   • renders the shared LessonShellSummaryCard plus a provenance block
 *     built ONLY from real payload fields (tutor, lesson, date, supports,
 *     observations, explainer outcome);
 *   • the content-source label renders ONLY when the payload carries
 *     persisted provenance — absent provenance shows no label at all,
 *     and no provider/model name ever appears;
 *   • honest not-found and error states via the house components.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SessionSummary } from "@aivo/lesson-shell";
import type { Result } from "@/lib/contracts/types";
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

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

type SummaryRow = { sessionId: string; summary: SessionSummary; createdAt: string };
const getLessonShellSummary = vi.fn<(sessionId: string) => Promise<Result<SummaryRow>>>();
vi.mock("@/lib/api/lesson-shell", async () => {
  const real = await vi.importActual<typeof import("@/lib/api/lesson-shell")>("@/lib/api/lesson-shell");
  return {
    ...real,
    getLessonShellSummary: (...args: [string]) => getLessonShellSummary(...args),
  };
});

// Spec 4 panels: default the tutor-svc reads to the QUIET unconfigured state
// (the honest absence in the service-less test topology). Panel behavior has
// its own suite (SessionReviewPanels.test.tsx).
vi.mock("@/lib/api/tutor-session-review", async () => {
  const real = await vi.importActual<typeof import("@/lib/api/tutor-session-review")>(
    "@/lib/api/tutor-session-review",
  );
  return {
    ...real,
    listTutorSessionActions: vi.fn(async () => ({
      status: "error" as const,
      error: { code: "SERVICE_UNCONFIGURED", message: "not wired" },
    })),
    listTutorSessionEvidence: vi.fn(async () => ({
      status: "error" as const,
      error: { code: "SERVICE_UNCONFIGURED", message: "not wired" },
    })),
  };
});

import { SessionReviewClient } from "./SessionReviewClient";

function summary(overrides: Partial<SessionSummary> = {}): SessionSummary {
  return {
    learnerId: "l1",
    learner: "Maya",
    tutorSlug: "nova",
    tutorName: "Nova",
    subject: "Math",
    lesson: "Fractions on a number line",
    skillCode: "3.NF.2",
    completed: true,
    date: "2026-08-10T15:00:00.000Z",
    mins: 18,
    hintsUsed: 2,
    breaks: 1,
    stars: 3,
    masteryFrom: 40,
    masteryTo: 55,
    confidence: { start: "okay", end: "good" },
    flagsUsed: ["Used fraction bars"],
    supportsActive: ["Read-aloud"],
    nextUp: "Compare fractions",
    homeworkTie: null,
    ...overrides,
  } as SessionSummary;
}

function ok(s: SessionSummary): Result<SummaryRow> {
  return {
    status: "success",
    data: { sessionId: "sess-1", summary: s, createdAt: "2026-08-10T15:20:00.000Z" },
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getLessonShellSummary.mockReset();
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

describe("SessionReviewClient", () => {
  it("renders the summary card plus a provenance block of real payload fields", async () => {
    getLessonShellSummary.mockResolvedValue(ok(summary()));
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-1" />);

    expect(getLessonShellSummary).toHaveBeenCalledWith("sess-1");
    // Centerpiece: the shared summary card.
    expect(text()).toContain("Maya finished “Fractions on a number line” with Nova");
    // Provenance block: tutor / lesson / date / supports / observations.
    expect(text()).toContain("About this session");
    expect(text()).toContain("Nova");
    expect(text()).toContain("Fractions on a number line");
    expect(text()).toContain("Read-aloud");
    expect(text()).toContain("Used fraction bars");
    // No explainer offered → no preview row.
    expect(text()).not.toContain("Preview watched");
  });

  it("shows the explainer outcome ONLY when the payload carries it", async () => {
    getLessonShellSummary.mockResolvedValue(
      ok(summary({ explainerOffered: true, explainerOutcome: "watched" })),
    );
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-1" />);
    expect(text()).toContain("Preview watched");
  });

  it("renders the content-source label only from persisted provenance — and no provider names", async () => {
    getLessonShellSummary.mockResolvedValue(
      ok({ ...summary(), contentSource: "reviewed_bank" } as unknown as SessionSummary),
    );
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-1" />);
    expect(text()).toContain("Reviewed assessment-bank item");
    // Truth rule: a bank serve NEVER claims AI generation.
    expect(text()).not.toContain("AI generated");
  });

  it("renders NO source label when the payload has no provenance", async () => {
    getLessonShellSummary.mockResolvedValue(ok(summary()));
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-1" />);
    expect(text()).not.toContain("Reviewed assessment-bank item");
    expect(text()).not.toContain("AI generated");
    expect(text()).not.toContain("Authored lesson");
  });

  it("renders the Spec 4 summary-driven panels ONLY when the payload carries their fields", async () => {
    // Absent fields → no panels at all (honest absence, no placeholders).
    getLessonShellSummary.mockResolvedValue(ok(summary()));
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-1" />);
    expect(text()).not.toContain("Supports used");
    expect(text()).not.toContain("On their own vs. with support");
    expect(text()).not.toContain("Where this lesson came from");

    // Present fields → the panels render from the real payload.
    getLessonShellSummary.mockResolvedValue(
      ok(
        summary({
          scaffoldsUsed: [{ name: "hint", count: 2 }, { name: "solve_together", count: 1 }],
          independent: { solo: 3, supported: 1 },
          templateId: "nova.comparing-fractions.v1",
          profileVersion: "1.2.0",
          servedTier: "checkpoint",
        } as Partial<SessionSummary>),
      ),
    );
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-1" />);
    expect(text()).toContain("In-session estimate");
    expect(text()).toContain("Not verified mastery — later review and independent checks decide that.");
    expect(text()).toContain("Independent 3 · With support 1");
    expect(text()).not.toContain("Skill mastery");
    expect(text()).toContain("Supports used");
    expect(text()).toContain("Hints × 2");
    expect(text()).toContain("Counts are from this session only.");
    expect(text()).toContain("On their own vs. with support");
    expect(text()).toContain("Work done with support is still growing toward independence — it isn't counted as mastered.");
    expect(text()).toContain("Where this lesson came from");
    expect(text()).toContain("nova.comparing-fractions.v1");
    expect(text()).toContain("Smart tutoring at key moments");
    // Never a provider/model name on a parent surface.
    expect(text()).not.toMatch(/openai|anthropic|claude|gpt|gemini/i);
  });

  it("renders the honest not-found state on NOT_FOUND / SVC_404", async () => {
    for (const code of ["NOT_FOUND", "SVC_404"]) {
      getLessonShellSummary.mockResolvedValue({
        status: "error",
        error: { code, message: "Summary not found" },
      });
      await render(<SessionReviewClient learnerId="l1" sessionId="missing" />);
      expect(text()).toContain("We couldn't find this session");
      expect(text()).toContain("Back to sessions");
    }
  });

  it("renders the house ErrorState (with retry) on other failures", async () => {
    getLessonShellSummary.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "boom" },
    });
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-1" />);
    expect(text()).toContain("We couldn't load this session");
    const retry = [...container!.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").includes("Try again"),
    );
    expect(retry).toBeTruthy();
  });

  it("AG7 (I1): renders a Studio summary cleanly with content provenance and no empty optional sections", async () => {
    getLessonShellSummary.mockResolvedValue(
      ok({
        ...summary({
          lesson: "Fractions on a number line",
          skillCode: "u.math.ccss.4-nf-a-1",
          breaks: 0,
          nextUp: "",
          confidence: {},
          flagsUsed: [],
          supportsActive: [],
          homeworkTie: null,
          scored: true,
          independent: { solo: 3, supported: 1 },
          attempted: 4,
        }),
        lessonSurface: "lesson_studio",
        contentSource: "generated",
      } as unknown as SessionSummary),
    );
    await render(<SessionReviewClient learnerId="l1" sessionId="sess-studio-1" />);

    expect(text()).toContain("Maya finished “Fractions on a number line” with Nova");
    expect(text()).toContain("AI generated & safety checked");
    expect(text()).toContain("On their own vs. with support");
    expect(text()).not.toContain("Next step");
    expect(text()).not.toContain("Supports used");
    expect(text()).not.toContain("Where this lesson came from");
    expect(text()).not.toContain("Active supports");
    expect(text()).not.toContain("What the tutor noticed");
    expect(text()).not.toMatch(/openai|anthropic|claude|gpt|gemini/i);
  });
});
