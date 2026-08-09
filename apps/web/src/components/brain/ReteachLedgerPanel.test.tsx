// @vitest-environment jsdom
/**
 * Teacher re-teach ledger drill-in (Adult & Admin Console — teacher lens).
 *
 *   • no recorded branch ⇒ NOTHING renders (never "no concerns");
 *   • an unavailable ledger read renders nothing either — absence of data is
 *     never presented as absence of struggle;
 *   • each branch shows the plain-language diagnosis, the same-skill re-teach
 *     sentence, and the re-check verdict, with pending kept honest;
 *   • the invariant line ships verbatim.
 *
 * Copy resolves from the REAL en.json, so the shipped sentences are locked.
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
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listLedger = vi.fn();
vi.mock("@/lib/api/lesson-shell", () => ({ listLessonShellLedger: () => listLedger() }));

import { ReteachLedgerPanel, flattenReteachRows } from "./ReteachLedgerPanel";

function session(partial: Partial<ShellLedgerSession>): ShellLedgerSession {
  return {
    sessionId: "sess-1",
    tutorSlug: "nova",
    tutorName: "Nova",
    subject: "Math",
    mode: "lesson",
    status: "completed",
    scoringMode: "graded",
    lessonTitle: "Add within 5",
    skillCode: "K.CC.2",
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

describe("flattenReteachRows", () => {
  it("flattens across sessions and orders newest branch first", () => {
    const rows = flattenReteachRows([
      {
        sessionId: "s1",
        tutorName: "Nova",
        lessonTitle: "Add within 5",
        reteach: [{ skillCode: "K.CC.2", diagnosis: "concept_gap", at: "2026-08-01T10:00:00.000Z", passed: true }],
      },
      {
        sessionId: "s2",
        tutorName: "Sage",
        lessonTitle: "Blending",
        reteach: [{ skillCode: "K.RF.2", diagnosis: "hint_dependent", at: "2026-08-05T10:00:00.000Z", passed: null }],
      },
    ]);
    expect(rows.map((r) => r.sessionId)).toEqual(["s2", "s1"]);
  });
});

describe("ReteachLedgerPanel", () => {
  it("renders nothing when no branch was recorded", async () => {
    listLedger.mockResolvedValue({ status: "success", data: { sessions: [session({})] } });
    const el = await render(<ReteachLedgerPanel learnerId="learner-1" />);
    expect(el.textContent).toBe("");
  });

  it("renders nothing when the ledger read is unavailable", async () => {
    listLedger.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
    const el = await render(<ReteachLedgerPanel learnerId="learner-1" />);
    expect(el.textContent).toBe("");
  });

  it("shows the diagnosis, the same-skill re-teach, the verdict and the invariant", async () => {
    listLedger.mockResolvedValue({
      status: "success",
      data: {
        sessions: [
          session({
            reteach: [
              { skillCode: "K.CC.2", diagnosis: "concept_gap", at: "2026-08-05T10:06:00.000Z", passed: true },
              { skillCode: "K.CC.3", diagnosis: "modality_mismatch", at: "2026-08-04T10:06:00.000Z", passed: false },
              { skillCode: "K.CC.4", diagnosis: "hint_dependent", at: "2026-08-03T10:06:00.000Z", passed: null },
            ],
          }),
        ],
      },
    });
    const el = await render(<ReteachLedgerPanel learnerId="learner-1" />);
    const text = el.textContent ?? "";
    expect(text).toContain("Re-teach ledger");
    expect(text).toContain("Concept gap — the idea hadn't landed before the check");
    expect(text).toContain("Modality mismatch");
    expect(text).toContain("Hint-dependent");
    expect(text).toContain('Nova re-taught K.CC.2 another way inside "Add within 5", then re-checked the same skill.');
    expect(text).toContain("Re-check passed independently.");
    expect(text).toContain("Re-check still needed solve-together support.");
    expect(text).toContain("Re-check hasn't been answered yet.");
    expect(text).toContain("Mastery updates only when the re-check passes independently.");
    // Honest-serve: no model-progress percentage anywhere in this panel.
    expect(text).not.toMatch(/\d+%/);
  });
});
