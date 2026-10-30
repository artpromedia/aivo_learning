// @vitest-environment jsdom
/**
 * TutorSurfaceRenderer fallback branch — the truthful unavailable state.
 * Design: AIVO Design Program Spec 3 §2.
 *
 * Contract pinned here:
 *   1. an adapter fallback renders a VISIBLE honest line (icon + words) with
 *      the typing surface — the alternate — already mounted beneath it;
 *   2. the line is announced once via a polite live region;
 *   3. the REASON (validation issue codes) never reaches learner-visible or
 *      AT-visible text — including screenReaderSummary, which used to carry
 *      the raw issue list;
 *   4. non-fallback free_text beats render with no such framing.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TutorStageBeat } from "@/lib/contracts/types";
import { normalizeStageBeats } from "@/lib/tutor-stage/beatAdapter";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      return vals ? `${full}:${JSON.stringify(vals)}` : full;
    };
    t.raw = (key: string) => key;
    return t;
  },
}));

import { TutorSurfaceRenderer } from "./TutorSurfaceRenderer";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

function fallbackBeat() {
  const [beat] = normalizeStageBeats([
    {
      id: "b1",
      type: "hologram_projector",
      narration: "Let's look at this together.",
      prompt: "Show what you know.",
    } as TutorStageBeat,
  ]);
  expect(beat.isFallback).toBe(true);
  return beat;
}

async function render(beat: ReturnType<typeof fallbackBeat>) {
  act(() => {
    root.render(<TutorSurfaceRenderer beat={beat} onCapture={vi.fn()} />);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

describe("TutorSurfaceRenderer fallback branch", () => {
  it("renders the honest line with the typing alternate already mounted", async () => {
    await render(fallbackBeat());
    // Visible honest line (mocked i18n echoes the key).
    expect(container.textContent).toContain("learner.lesson.unavailable.typedFallbackLine");
    // Icon + words, never color alone.
    const icon = Array.from(container.querySelectorAll("[aria-hidden]")).find(
      (el) => el.textContent === "✏️",
    );
    expect(icon).toBeTruthy();
    // The alternate — the free-text surface — is mounted, not offered as a promise.
    expect(container.querySelector("textarea")).toBeTruthy();
  });

  it("announces once politely and does not re-announce on re-render", async () => {
    const beat = fallbackBeat();
    await render(beat);
    // The scoring receipt review owns its own status region (covered by its suites).
    const region = container.querySelector('[aria-live="polite"]:not([data-testid="surface-receipt-review"] *)');
    expect(region?.textContent).toBe("learner.lesson.unavailable.typedFallbackLine");
    await render(beat); // re-render, same beat
    expect(container.querySelectorAll('[aria-live="polite"]:not([data-testid="surface-receipt-review"] *)')).toHaveLength(1);
    expect(container.querySelector('[aria-live="polite"]:not([data-testid="surface-receipt-review"] *)')?.textContent).toBe(
      "learner.lesson.unavailable.typedFallbackLine",
    );
    expect(container.querySelector('[aria-live="assertive"]')).toBeNull();
  });

  it("keeps the REASON out of learner-visible and AT-visible text", async () => {
    const beat = fallbackBeat();
    // The adapter recorded the truth for ops…
    expect(beat.validationIssues.join(",")).toContain("unsupported_surface_type");
    // …but no longer smuggles it into the AT-facing summary…
    expect(beat.surface.accessibility.screenReaderSummary).toBeUndefined();
    await render(beat);
    // …and nothing in the DOM carries it.
    expect(container.innerHTML).not.toContain("unsupported_surface_type");
    expect(container.innerHTML).not.toContain("hologram_projector");
  });

  it("renders plain free_text beats without the fallback framing", async () => {
    const [beat] = normalizeStageBeats([
      { id: "b2", type: "free_text", prompt: "Type it out." } as TutorStageBeat,
    ]);
    // free_text is not a direct-render type, so the adapter marks it fallback;
    // construct a genuine non-fallback one to pin the negative case.
    const direct = { ...beat, isFallback: false };
    await render(direct);
    expect(container.textContent).not.toContain("typedFallbackLine");
    expect(container.querySelector('[aria-live="polite"]:not([data-testid="surface-receipt-review"] *)')).toBeNull();
    expect(container.querySelector("textarea")).toBeTruthy();
  });
});
