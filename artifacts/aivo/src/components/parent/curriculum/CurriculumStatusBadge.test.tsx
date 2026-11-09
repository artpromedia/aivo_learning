// @vitest-environment jsdom
/**
 * CurriculumStatusBadge — invariant coverage:
 *   1. every one of the 16 curriculum states renders BOTH a non-color dot
 *      and a text label (status is never color-only, WCAG 1.4.1)
 *   2. STANDARDS_ALIGNED always renders the "School pacing is not
 *      connected." disclaimer sentence (design invariant 2 — a standards
 *      match must never read as a school connection)
 *
 * Translations resolve from the REAL messages/en.json so the test locks
 * the actual shipped sentence, not a mocked key echo.
 */
import { describe, it, expect, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => {
      if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[part];
      return undefined;
    }, messages);
  return {
    useTranslations: (ns: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const raw = lookup(`${ns}.${key}`);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return t;
    },
  };
});

import { CurriculumStatusBadge, CURRICULUM_STATES } from "./CurriculumStatusBadge";
import en from "../../../../messages/en.json";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render(state: string) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <CurriculumStatusBadge
        state={state}
        values={{
          district: "Springfield USD",
          teacherOrClass: "Ms. Rivera",
          framework: "CCSS",
          teacher: "Ms. Rivera",
          date: "Sep 2",
        }}
      />,
    );
  });
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
});

describe("CurriculumStatusBadge (16-state truth model)", () => {
  it("covers exactly the 16 server states", () => {
    // 10 original ADR-0013 states + 6 Classroom Sync (ADR 0044) states
    // (TEACHER_CURRICULUM + the 5 LMS_* connection states).
    expect(CURRICULUM_STATES).toHaveLength(16);
    const stateKeys = Object.keys(
      (en as Record<string, any>).parent.curriculum.states,
    ).filter((k) => !k.endsWith("_disclaimer"));
    for (const s of CURRICULUM_STATES) expect(stateKeys).toContain(s);
  });

  for (const state of CURRICULUM_STATES) {
    it(`${state} renders dot + text (never color-only)`, () => {
      const el = render(state);
      // leading dot: the Badge's aria-hidden bg-current dot span
      const dot = el.querySelector("span.bg-current[aria-hidden]");
      expect(dot, `${state} must render the status dot`).toBeTruthy();
      // text label: non-empty, resolved from real en.json (no bare key)
      const text = (el.textContent ?? "").trim();
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain("parent.curriculum");
    });
  }

  it("STANDARDS_ALIGNED always includes the pacing disclaimer sentence", () => {
    const el = render("STANDARDS_ALIGNED");
    const disclaimer = (en as Record<string, any>).parent.curriculum.states
      .STANDARDS_ALIGNED_disclaimer as string;
    expect(disclaimer).toBe("School pacing is not connected.");
    expect(el.textContent).toContain(disclaimer);
    expect(el.querySelector("[data-standards-disclaimer]")).toBeTruthy();
  });

  it("no other state renders the disclaimer", () => {
    for (const state of CURRICULUM_STATES.filter((s) => s !== "STANDARDS_ALIGNED")) {
      const el = render(state);
      expect(el.querySelector("[data-standards-disclaimer]"), state).toBeNull();
      act(() => root?.unmount());
      container?.remove();
    }
  });
});
