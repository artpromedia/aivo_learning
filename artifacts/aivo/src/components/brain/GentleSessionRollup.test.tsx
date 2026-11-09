// @vitest-environment jsdom
/**
 * Therapist gentle roll-up (Adult & Admin Console — therapist lens).
 *
 *   • only gentle-scored tutors roll up — a graded session can never be
 *     counted under "attempts are never marked wrong";
 *   • accepted attempts, typed fallbacks and check-in chips aggregate per
 *     tutor; the confidence trend takes the first recorded start chip and the
 *     last recorded end chip, in session order;
 *   • the check-in tallies are labelled never scored, and no percentage or
 *     score appears anywhere;
 *   • nothing renders when there is no gentle practice to report.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ShellLedgerSession } from "@/lib/api/lesson-shell";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  /** Minimal ICU: {var} plus {var, plural, one {…} other {…}} with `#`. */
  const format = (raw: string, vals?: Record<string, unknown>): string => {
    const plural = /\{(\w+),\s*plural,\s*one\s*\{([^{}]*)\}\s*other\s*\{([^{}]*)\}\s*\}/g;
    const withPlurals = raw.replace(plural, (_, name: string, one: string, other: string) => {
      const n = Number(vals?.[name] ?? 0);
      return (n === 1 ? one : other).replace(/#/g, String(n));
    });
    return withPlurals.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  };
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return format(raw, vals);
    },
  };
});

const listLedger = vi.fn();
vi.mock("@/lib/api/lesson-shell", () => ({ listLessonShellLedger: () => listLedger() }));
const listGoals = vi.fn();
vi.mock("@/lib/api", () => ({ listTherapyGoals: () => listGoals() }));

import { GentleSessionRollup, rollUpGentleSessions } from "./GentleSessionRollup";

function session(partial: Partial<ShellLedgerSession>): ShellLedgerSession {
  return {
    sessionId: "sess-1",
    tutorSlug: "echo",
    tutorName: "Echo",
    subject: "Speech",
    mode: "lesson",
    status: "completed",
    scoringMode: "gentle",
    lessonTitle: "Saying /s/ at the start",
    skillCode: "SPEECH.S1",
    startedAt: "2026-08-01T10:00:00.000Z",
    completedAt: "2026-08-01T10:09:00.000Z",
    reteach: [],
    acceptedAttempts: 0,
    voiceFallbacks: 0,
    checkins: [],
    confidence: { start: null, end: null },
    ...partial,
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function render(ui: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(ui);
  });
  return container;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

describe("rollUpGentleSessions", () => {
  it("excludes graded and unscored-reflective tutors", () => {
    const rolled = rollUpGentleSessions([
      session({ sessionId: "a" }),
      session({ sessionId: "b", tutorSlug: "nova", tutorName: "Nova", scoringMode: "graded" }),
      session({ sessionId: "c", tutorSlug: "muse", tutorName: "Muse", scoringMode: "unscored_reflective" }),
    ]);
    expect(rolled.map((g) => g.tutorSlug)).toEqual(["echo"]);
    expect(rolled[0].sessions).toBe(1);
  });

  it("sums attempts + fallbacks and takes the trend ends in session order", () => {
    const rolled = rollUpGentleSessions([
      session({
        sessionId: "late",
        startedAt: "2026-08-05T10:00:00.000Z",
        acceptedAttempts: 5,
        voiceFallbacks: 0,
        confidence: { start: "Okay", end: "Just right" },
        checkins: ["Sunny", "Sunny"],
      }),
      session({
        sessionId: "early",
        startedAt: "2026-08-01T10:00:00.000Z",
        acceptedAttempts: 6,
        voiceFallbacks: 1,
        confidence: { start: "A little nervous", end: "Okay" },
        checkins: ["Cloudy", "Sunny"],
      }),
    ]);
    expect(rolled[0].sessions).toBe(2);
    expect(rolled[0].acceptedAttempts).toBe(11);
    expect(rolled[0].voiceFallbacks).toBe(1);
    expect(rolled[0].confidenceStart).toBe("A little nervous");
    expect(rolled[0].confidenceEnd).toBe("Just right");
    expect(rolled[0].checkins).toEqual([
      { label: "Sunny", count: 3 },
      { label: "Cloudy", count: 1 },
    ]);
  });
});

describe("GentleSessionRollup", () => {
  it("renders nothing without gentle practice", async () => {
    listLedger.mockResolvedValue({
      status: "success",
      data: { sessions: [session({ tutorSlug: "nova", scoringMode: "graded" })] },
    });
    listGoals.mockResolvedValue({ status: "success", data: [] });
    const el = await render(<GentleSessionRollup learnerId="learner-1" />);
    expect(el.textContent).toBe("");
  });

  it("frames attempts as accepted, counts typed fallback, and never scores check-ins", async () => {
    listLedger.mockResolvedValue({
      status: "success",
      data: {
        sessions: [
          session({
            acceptedAttempts: 11,
            voiceFallbacks: 1,
            confidence: { start: "A little nervous", end: "Just right" },
            checkins: ["Sunny", "Sunny", "Cloudy"],
          }),
          session({ sessionId: "sess-2", startedAt: "2026-08-02T10:00:00.000Z" }),
        ],
      },
    });
    listGoals.mockResolvedValue({
      status: "success",
      data: [{ id: "g1", learnerId: "learner-1", title: "/s/ initial position · word level", description: "", area: "Articulation", progressPct: 40, sessionsDone: 2, sessionsTotal: 10, nextReview: "2026-09-01", evidenceCount: { sessions: 2, docs: 0, media: 0 }, status: "on_track" }],
    });
    const el = await render(<GentleSessionRollup learnerId="learner-1" />);
    const text = el.textContent ?? "";
    expect(text).toContain("Practice sessions · gentle scoring");
    expect(text).toContain("Goals you set");
    expect(text).toContain("/s/ initial position · word level");
    expect(text).toContain("2 practice sessions · never timed.");
    expect(text).toContain("11 attempts accepted — attempts are never marked wrong.");
    expect(text).toContain("Typed fallback used once — it counts equally.");
    expect(text).toContain("Confidence trend (learner check-ins)");
    expect(text).toContain('"A little nervous" → "Just right"');
    expect(text).toContain("Check-ins · never scored");
    expect(text).toContain("Sunny ×2 · Cloudy ×1");
    expect(text).not.toMatch(/\d+%/);
  });

  it("omits the typed-fallback line when the learner never fell back", async () => {
    listLedger.mockResolvedValue({ status: "success", data: { sessions: [session({ acceptedAttempts: 4 })] } });
    listGoals.mockResolvedValue({ status: "success", data: [] });
    const el = await render(<GentleSessionRollup learnerId="learner-1" />);
    expect(el.textContent ?? "").not.toContain("Typed fallback");
  });
});
