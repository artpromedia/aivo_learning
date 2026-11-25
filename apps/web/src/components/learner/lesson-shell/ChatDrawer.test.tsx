// @vitest-environment jsdom
/**
 * ChatDrawer regression tests:
 * Preserves typed refusal reasons (plan_updated, temporary_outage with retry,
 * curated_mode) so model outages or plan updates show an honest, calm fallback
 * without losing learner work.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const tutorTurn = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  tutorTurn: (...args: unknown[]) => tutorTurn(...args),
}));

const { ChatDrawer } = await import("./ChatDrawer");

const TUTOR = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "",
  shell: "Math workspace",
};

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

describe("ChatDrawer — typed refusal reasons", () => {
  let rendered: IntlRender | null = null;

  beforeEach(() => {
    tutorTurn.mockReset();
    HTMLElement.prototype.scrollTo = vi.fn();
  });

  afterEach(() => {
    rendered?.unmount();
    rendered = null;
  });

  async function askChip() {
    const chip = rendered!.container.querySelectorAll("button")[2] as HTMLButtonElement;
    await act(async () => {
      chip.click();
    });
    await flush();
  }

  it("renders a calm retryable fallback on temporary outage without losing work", async () => {
    tutorTurn
      .mockResolvedValueOnce({
        status: "error",
        error: { code: "SVC_503", details: { code: "profile_temporarily_unavailable" }, message: "unavailable" },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: { utterance: "Try lining up the two fraction bars!", action: "explain" },
      });

    rendered = await renderWithIntl(
      <ChatDrawer
        tutor={TUTOR}
        learnerId="lrn-1"
        tutorSlug="nova"
        mode="lesson"
        sessionId="sess-1"
        stepId="step-1"
        stepPrompt="Compare 1/2 and 2/4"
        prefill={null}
        onClose={vi.fn()}
        onLog={vi.fn()}
        onDiscoveryFailure={vi.fn(() => false)}
      />,
    );

    await askChip();
    const outageMsg = rendered.container.querySelector('[data-refusal-reason="temporary_outage"]');
    expect(outageMsg).toBeTruthy();
    expect(outageMsg?.textContent).toContain("Your lesson work is safe");

    const retryBtn = rendered.container.querySelector('[data-testid="chat-retry-turn"]') as HTMLButtonElement;
    expect(retryBtn).toBeTruthy();
    await act(async () => {
      retryBtn.click();
    });
    await flush();
    expect(rendered.container.textContent).toContain("Try lining up the two fraction bars!");
  });

  it("renders a learner-safe plan_updated refusal without IEP/diagnosis jargon", async () => {
    tutorTurn.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_409", details: { code: "iep_goal_removed_by_amendment" }, message: "removed" },
    });

    rendered = await renderWithIntl(
      <ChatDrawer
        tutor={TUTOR}
        learnerId="lrn-1"
        tutorSlug="nova"
        mode="lesson"
        sessionId="sess-1"
        stepId="step-1"
        stepPrompt="Compare 1/2 and 2/4"
        prefill={null}
        onClose={vi.fn()}
        onLog={vi.fn()}
        onDiscoveryFailure={vi.fn(() => false)}
      />,
    );

    await askChip();
    const msg = rendered.container.querySelector('[data-refusal-reason="plan_updated"]');
    expect(msg).toBeTruthy();
    expect(msg?.textContent).toContain("Your learning plan was just updated");
    expect(msg?.textContent?.toLowerCase()).not.toContain("iep");
  });

  it("preserves generation-off curated_mode badge and calm copy", async () => {
    tutorTurn.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_503", details: { code: "generation_off" }, message: "curated only" },
    });

    rendered = await renderWithIntl(
      <ChatDrawer
        tutor={TUTOR}
        learnerId="lrn-1"
        tutorSlug="nova"
        mode="lesson"
        sessionId="sess-1"
        stepId="step-1"
        stepPrompt="Compare 1/2 and 2/4"
        prefill={null}
        onClose={vi.fn()}
        onLog={vi.fn()}
        onDiscoveryFailure={vi.fn(() => false)}
      />,
    );

    await askChip();
    const msg = rendered.container.querySelector('[data-refusal-reason="curated_mode"]');
    expect(msg).toBeTruthy();
    expect(msg?.textContent).toContain("Guided mode");
    expect(msg?.textContent).toContain("guided lesson tips");
  });

  it("routes Discovery review from a tutor turn to the learner hold", async () => {
    const error = { code: "SVC_409", details: { error: "discovery_review_required" } };
    const onDiscoveryFailure = vi.fn(() => true);
    const onClose = vi.fn();
    tutorTurn.mockResolvedValueOnce({ status: "error", error });

    rendered = await renderWithIntl(
      <ChatDrawer
        tutor={TUTOR}
        learnerId="lrn-1"
        tutorSlug="nova"
        mode="lesson"
        sessionId="sess-1"
        stepId="step-1"
        stepPrompt="Compare 1/2 and 2/4"
        prefill={null}
        onClose={onClose}
        onLog={vi.fn()}
        onDiscoveryFailure={onDiscoveryFailure}
      />,
    );

    await askChip();
    expect(onDiscoveryFailure).toHaveBeenCalledWith(error);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
