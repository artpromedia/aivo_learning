// @vitest-environment jsdom
/**
 * B13 — the evidence drawer's Retry must actually retry.
 *
 * The audited defect: Retry reset state, then re-invoked toggle() against a
 * stale `open` closure — the drawer CLOSED and no fetch was issued. These
 * cases pin the fix: Retry calls the explicit load function, the drawer
 * stays open, and a stale response for a previous citation identity is
 * discarded instead of rendering under the new one.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const getEvidencePreview = vi.fn();
vi.mock("@/lib/api/iepCanonical", () => ({
  getEvidencePreview: (...a: unknown[]) => getEvidencePreview(...a),
}));

import { EvidencePreview } from "./EvidencePreview";

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  getEvidencePreview.mockReset();
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

const PROPS = {
  kind: "therapy_session_note",
  evidenceId: "ev-1",
  learnerId: "learner-1",
  kindLabel: "Therapy session note",
};

describe("EvidencePreview retry (B13)", () => {
  it("Retry issues a REAL reload and keeps the drawer open", async () => {
    getEvidencePreview.mockResolvedValueOnce({ status: "error", error: { code: "SVC_502" } });
    render(<EvidencePreview {...PROPS} />);

    const disclosure = host!.querySelector("button")!;
    await act(async () => disclosure.click());
    await flush();
    expect(host!.textContent).toContain("could not be loaded");
    expect(getEvidencePreview).toHaveBeenCalledTimes(1);

    // The fix: Retry fetches again and the drawer STAYS open with the
    // loaded excerpt — the audited behavior closed it with no fetch.
    getEvidencePreview.mockResolvedValueOnce({
      status: "success",
      data: { state: "available", title: "Session note — May 12", excerpt: "Two transitions independently." },
    });
    const retry = [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Try again"))!;
    await act(async () => retry.click());
    await flush();

    expect(getEvidencePreview).toHaveBeenCalledTimes(2);
    expect(disclosure.getAttribute("aria-expanded")).toBe("true");
    expect(host!.textContent).toContain("Two transitions independently.");
  });

  it("a response for a PREVIOUS citation identity is discarded", async () => {
    let resolveFirst: (v: unknown) => void = () => {};
    getEvidencePreview.mockReturnValueOnce(new Promise((res) => (resolveFirst = res)));
    render(<EvidencePreview {...PROPS} />);
    await act(async () => host!.querySelector("button")!.click());

    // The citation identity changes while the first fetch is in flight.
    act(() => root!.render(<EvidencePreview {...PROPS} evidenceId="ev-2" />));
    await flush();

    // The stale response lands — it must NOT render under ev-2.
    await act(async () => {
      resolveFirst({
        status: "success",
        data: { state: "available", title: "Stale note", excerpt: "Old child's content" },
      });
    });
    await flush();
    expect(host!.textContent).not.toContain("Old child's content");
  });
});
