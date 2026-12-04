// @vitest-environment jsdom
/**
 * AdaptiveBaselineRunner — the guardian consent step is the ONE enrollment
 * consent (product owner decision 2026-12-03): it shows the AI-use disclosure
 * above the agreement, the agreement starts unchecked, and agreeing records
 * exactly `ai_tutoring,data_processing,third_party_ai` with an evidenceRef
 * naming the surface and the disclosure text version.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams("learnerId=lrn-1&name=Leo"),
}));
vi.mock("@/components/discovery/player/service", () => {
  const legacy = async () => ({ status: "legacy" });
  return {
    browserDiscoveryClient: () => ({ state: legacy, start: legacy, answer: legacy, pause: legacy, report: legacy, approve: legacy, correct: legacy }),
  };
});

import AdaptiveBaselineRunner from "../AdaptiveBaselineRunner";

const flush = async () => {
  for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
};
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("AdaptiveBaselineRunner — the one enrollment consent", () => {
  let grants: Array<Record<string, unknown>>;
  beforeEach(() => {
    grants = [];
    document.body.innerHTML = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("/api/compliance/consent")) {
          if (init?.method === "POST") {
            grants.push(JSON.parse(String(init.body)));
            return json({ status: "success", data: { id: "c1", status: "active" } });
          }
          return json({ status: "success", data: { learnerId: "lrn-1", active: false, thirdPartyAi: false } });
        }
        return json({});
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("shows the AI-use disclosure above an unchecked agreement and records exactly the enrollment scope", async () => {
    const view = await renderWithIntl(<AdaptiveBaselineRunner context="parent" exitHref="/parent" />);
    await flush();
    // Intro → the guardian consent step (the ledger says no consent yet).
    await act(async () => { (view.container.querySelector("button") as HTMLButtonElement).click(); });
    await flush();

    const step = view.container.querySelector('[data-testid="baseline-consent-step"]');
    expect(step).toBeTruthy();
    const disclosure = step!.querySelector('[data-testid="ai-use-disclosure"]');
    expect(disclosure).toBeTruthy();
    expect(disclosure!.textContent).toContain("How AI is used");
    expect(disclosure!.textContent).toContain(
      "Until Aivo's own models are qualified, a third-party AI provider runs these models. It receives the information about your child that is needed to create these lessons and assessments. Our list of subprocessors names this provider.",
    );
    const checkbox = step!.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(checkbox.checked).toBe(false);
    expect(Boolean(disclosure!.compareDocumentPosition(checkbox) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(step!.textContent).toContain("I also agree to the AI use described above, including the third-party AI provider.");

    const agree = () => [...step!.querySelectorAll("button")].find((b) => b.textContent === "I agree — continue") as HTMLButtonElement;
    expect(agree().disabled).toBe(true);
    await act(async () => { checkbox.click(); });
    await act(async () => { agree().click(); });
    await flush();

    expect(grants).toEqual([
      {
        action: "grant",
        learnerId: "lrn-1",
        method: "in_app_attestation",
        scope: "ai_tutoring,data_processing,third_party_ai",
        evidenceRef: "web/onboarding/baseline-adaptive#guardian-consent;policy-text=enrollment-ai-disclosure/2026-12-04",
      },
    ]);
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });
});
