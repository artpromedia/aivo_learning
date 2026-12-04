// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";

const pushSpy = vi.fn();
const replaceSpy = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushSpy,
    replace: replaceSpy,
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

// The runner now opens through the generated-discovery gate; this suite pins
// the legacy proctored runner, so the discovery service reports the legacy
// pathway (the fetch stubs below only know the baseline API).
vi.mock("@/components/discovery/player/service", () => {
  const legacy = async () => ({ status: "legacy" });
  return {
    browserDiscoveryClient: () => ({
      state: legacy,
      start: legacy,
      answer: legacy,
      pause: legacy,
      report: legacy,
      approve: legacy,
      correct: legacy,
    }),
  };
});

import AdaptiveBaselineRunner from "../AdaptiveBaselineRunner";

const LEARNER_ID = "44444444-5555-4666-8777-888888888888";
const SESSION_ID = "99999999-aaaa-4bbb-8ccc-dddddddddddd";
const STAFF_NAME = "Ms. Elena Rivera";
const LEARNER_NAME = "Maya Lin";
const EXIT_HREF = `/teacher/students/${LEARNER_ID}/adaptive`;

function makeItem(n: number) {
  return {
    servedActivityId: `srv-act-${n}`,
    servedItemId: `srv-item-${n}`,
    domain: "MATH",
    area: "fractions",
    section: "math",
    prompt: `Which picture shows 1/${n + 1} shaded?`,
    choices: [
      { id: "a", label: "Option A" },
      { id: "b", label: "Option B" },
    ],
  };
}

const flush = async () => {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

function expectPersistentAttribution(container: HTMLElement) {
  const banner = container.querySelector('[data-testid="proctor-attribution-banner"]');
  expect(banner).toBeTruthy();
  expect(banner?.textContent).toContain(`Facilitated by ${STAFF_NAME}, answered by ${LEARNER_NAME}`);
  expect(banner?.textContent).toContain("Adult-mediated");
}

function buttonByText(root: ParentNode, label: string): HTMLButtonElement {
  const match = [...root.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
    b.textContent?.includes(label),
  );
  if (!match) throw new Error(`Button containing "${label}" not found`);
  return match;
}

describe("AdaptiveBaselineRunner (context='school_proctor') — all 6 Proctored Run states", () => {
  beforeEach(() => {
    pushSpy.mockReset();
    replaceSpy.mockReset();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("1 & 2 & 3: renders persistent attribution across Item, Break offered, and plain Finished screen without profile/levels/placements", async () => {
    const calledUrls: string[] = [];
    const respondPayloads: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        calledUrls.push(url);
        if (url.endsWith("/start")) {
          return new Response(
            JSON.stringify({
              sessionId: SESSION_ID,
              resumed: true,
              itemsAnswered: 4,
              done: false,
              item: makeItem(1),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/respond")) {
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          respondPayloads.push(body);
          if (respondPayloads.length === 1) {
            return new Response(
              JSON.stringify({
                itemsAnswered: 5,
                done: false,
                offerBreak: true,
                item: makeItem(2),
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }
          return new Response(
            JSON.stringify({
              itemsAnswered: 6,
              done: true,
              item: null,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/pause")) {
          return new Response(
            JSON.stringify({ paused: true, pausedAt: "2026-11-12T10:05:00.000Z", breaksTaken: 1 }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/finalize")) {
          return new Response(
            JSON.stringify({
              finalized: true,
              profileId: "hidden-profile",
              domains: [{ domain: "MATH", estimatedGradeEquiv: 4.5, confidence: 0.9 }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }),
    );

    const view = await renderWithIntl(
      <AdaptiveBaselineRunner
        context="school_proctor"
        facilitatorName={STAFF_NAME}
        learnerIdOverride={LEARNER_ID}
        learnerNameOverride={LEARNER_NAME}
        exitHref={EXIT_HREF}
        autoResume
      />,
    );
    await flush();
    expect(view.intlErrors).toEqual([]);

    // State 1: Item
    expectPersistentAttribution(view.container);
    expect(view.container.textContent).toContain("Which picture shows 1/2 shaded?");

    await act(async () => {
      buttonByText(view.container, "Option A").click();
    });
    await act(async () => {
      buttonByText(view.container, "That's my answer").click();
    });
    await flush();

    // Adult-mediated telemetry & operationId sent
    expect(respondPayloads).toHaveLength(1);
    expect(typeof respondPayloads[0]?.operationId).toBe("string");
    expect((respondPayloads[0]?.telemetry as Record<string, unknown>)?.partnerAssisted).toBe(true);

    // State 2: Break offered — modal open while attribution header stays visible
    expectPersistentAttribution(view.container);
    const breakDialog = view.container.querySelector('[role="dialog"][aria-label="Break time"]');
    expect(breakDialog).toBeTruthy();
    expect(breakDialog?.getAttribute("aria-modal")).toBe("true");

    await act(async () => {
      buttonByText(breakDialog!, "Take a breather").click();
    });
    await flush();
    expect(calledUrls.some((u) => u.endsWith("/pause"))).toBe(true);
    // Breather stays open until explicitly continued
    const breather = view.container.querySelector('[data-testid="baseline-breather-view"]');
    expect(breather).toBeTruthy();
    await act(async () => {
      buttonByText(breather!, "I'm ready to continue").click();
    });
    await flush();
    expect(view.container.querySelector('[data-testid="baseline-breather-view"]')).toBeNull();

    // Complete final item → exitTicket → State 3: Finished
    await act(async () => {
      buttonByText(view.container, "Option B").click();
    });
    await act(async () => {
      buttonByText(view.container, "That's my answer").click();
    });
    await flush();

    expectPersistentAttribution(view.container);
    await act(async () => {
      buttonByText(view.container, "Skip").click();
    });
    await flush();

    // State 3: Finished — plain "saved, the family will review it" ending
    expectPersistentAttribution(view.container);
    const finished = view.container.querySelector('[data-testid="proctor-finished"]')!;
    expect(finished).toBeTruthy();
    expect(finished.getAttribute("role")).toBe("status");
    expect(finished.textContent).toContain(`Discovery saved for ${LEARNER_NAME}`);
    expect(finished.textContent).toContain(
      `Every response is saved and recorded as adult-mediated. ${LEARNER_NAME}'s family will review the learning profile.`,
    );
    // Decision 6: NEVER call /placements and NEVER render levels/scores/profile
    expect(calledUrls.some((u) => u.includes("/placements"))).toBe(false);
    expect(view.container.textContent).not.toContain("4.5");
    expect(view.container.textContent).not.toContain("hidden-profile");

    await act(async () => {
      buttonByText(finished, "Back to learner").click();
    });
    expect(pushSpy).toHaveBeenCalledWith(EXIT_HREF);
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("4: renders a calm non-error stop when school proctoring policy is withdrawn mid-run", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.endsWith("/start")) {
          return new Response(
            JSON.stringify({
              sessionId: SESSION_ID,
              resumed: true,
              itemsAnswered: 2,
              done: false,
              item: makeItem(1),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/respond")) {
          return new Response(
            JSON.stringify({
              error: "assessment_capability_denied",
              reason: "school_proctoring_not_permitted",
              permitted: ["adult_instrument"],
            }),
            { status: 403, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }),
    );

    const view = await renderWithIntl(
      <AdaptiveBaselineRunner
        context="school_proctor"
        facilitatorName={STAFF_NAME}
        learnerIdOverride={LEARNER_ID}
        learnerNameOverride={LEARNER_NAME}
        exitHref={EXIT_HREF}
        autoResume
      />,
    );
    await flush();

    await act(async () => {
      buttonByText(view.container, "Option A").click();
    });
    await act(async () => {
      buttonByText(view.container, "That's my answer").click();
    });
    await flush();

    expectPersistentAttribution(view.container);
    const calmStop = view.container.querySelector('[data-testid="proctor-policy-withdrawn"]')!;
    expect(calmStop).toBeTruthy();
    expect(calmStop.getAttribute("role")).toBe("status");
    expect(view.container.querySelector('[role="alert"]')).toBeNull();
    expect(calmStop.textContent).toContain("School proctoring has ended for this session");
    expect(calmStop.textContent).toContain("Every answer completed so far is saved");
    expect(calmStop.textContent).toContain(`${LEARNER_NAME}'s family can continue from this exact spot`);
    expect(calmStop.textContent).not.toContain("Try again");
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("5: renders a calm non-disclosing stop when guardian consent is withdrawn mid-run", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.endsWith("/start")) {
          return new Response(
            JSON.stringify({
              sessionId: SESSION_ID,
              resumed: true,
              itemsAnswered: 3,
              done: false,
              item: makeItem(1),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/respond")) {
          return new Response(JSON.stringify({ error: "coppa_consent_required" }), {
            status: 403,
            headers: { "content-type": "application/json" },
          });
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }),
    );

    const view = await renderWithIntl(
      <AdaptiveBaselineRunner
        context="school_proctor"
        facilitatorName={STAFF_NAME}
        learnerIdOverride={LEARNER_ID}
        learnerNameOverride={LEARNER_NAME}
        exitHref={EXIT_HREF}
        autoResume
      />,
    );
    await flush();

    await act(async () => {
      buttonByText(view.container, "Option A").click();
    });
    await act(async () => {
      buttonByText(view.container, "That's my answer").click();
    });
    await flush();

    expectPersistentAttribution(view.container);
    const calmStop = view.container.querySelector('[data-testid="proctor-consent-withdrawn"]')!;
    expect(calmStop).toBeTruthy();
    expect(calmStop.getAttribute("role")).toBe("status");
    expect(view.container.querySelector('[role="alert"]')).toBeNull();
    expect(calmStop.textContent).toContain("Discovery is paused while we wait on the family");
    expect(calmStop.textContent).toContain("Every answer completed so far is saved");
    // Privacy rule: staff never see family consent details
    expect(calmStop.textContent?.toLowerCase()).not.toContain("consent");
    expect(calmStop.textContent?.toLowerCase()).not.toContain("coppa");
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("6: preserves held choice and replays identical operationId on Connection lost -> Try again", async () => {
    const operationIds: string[] = [];
    let respondCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/start")) {
          return new Response(
            JSON.stringify({
              sessionId: SESSION_ID,
              resumed: true,
              itemsAnswered: 1,
              done: false,
              item: makeItem(1),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/respond")) {
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          operationIds.push(String(body.operationId));
          respondCount += 1;
          if (respondCount === 1) {
            return new Response(JSON.stringify({ error: "service_unreachable" }), {
              status: 503,
              headers: { "content-type": "application/json" },
            });
          }
          return new Response(
            JSON.stringify({
              itemsAnswered: 2,
              done: false,
              item: makeItem(2),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }),
    );

    const view = await renderWithIntl(
      <AdaptiveBaselineRunner
        context="school_proctor"
        facilitatorName={STAFF_NAME}
        learnerIdOverride={LEARNER_ID}
        learnerNameOverride={LEARNER_NAME}
        exitHref={EXIT_HREF}
        autoResume
      />,
    );
    await flush();

    const optionA = buttonByText(view.container, "Option A");
    await act(async () => {
      optionA.click();
    });
    await act(async () => {
      buttonByText(view.container, "That's my answer").click();
    });
    await flush();

    // State 6: Connection lost modal open, Offline chip shown, Option A still selected underneath
    expectPersistentAttribution(view.container);
    expect(view.container.querySelector('[data-testid="proctor-offline-chip"]')).toBeTruthy();
    expect(optionA.getAttribute("role")).toBe("radio");
    expect(optionA.getAttribute("aria-checked")).toBe("true");
    expect(optionA.getAttribute("data-held")).toBe("true");

    const modal = view.container.querySelector('[data-testid="proctor-connection-lost"]')!;
    expect(modal).toBeTruthy();
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(modal.textContent).toContain("Connection lost");
    expect(modal.textContent).toContain("Held selection: Option A");

    await act(async () => {
      buttonByText(modal, "Try again").click();
    });
    await flush();

    expect(operationIds).toHaveLength(2);
    expect(operationIds[0]).toBe(operationIds[1]);
    expect(view.container.querySelector('[data-testid="proctor-connection-lost"]')).toBeNull();
    expect(view.container.textContent).toContain("Which picture shows 1/3 shaded?");
    expectPersistentAttribution(view.container);
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("7: renders dedicated recoverable retry state (not offline) for 503 access_context_unavailable in school_proctor mode", async () => {
    let startCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.endsWith("/start")) {
          startCalls += 1;
          if (startCalls === 1) {
            return new Response(
              JSON.stringify({
                error: "access_context_unavailable",
                code: "access_context_unavailable",
              }),
              { status: 503, headers: { "content-type": "application/json" } },
            );
          }
          return new Response(
            JSON.stringify({
              sessionId: SESSION_ID,
              done: false,
              item: makeItem(1),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }),
    );

    const view = await renderWithIntl(
      <AdaptiveBaselineRunner
        context="school_proctor"
        facilitatorName={STAFF_NAME}
        learnerIdOverride={LEARNER_ID}
        learnerNameOverride={LEARNER_NAME}
        exitHref={EXIT_HREF}
        autoResume
      />,
    );
    await flush();

    expectPersistentAttribution(view.container);
    const card = view.container.querySelector('[data-testid="baseline-access-context-unavailable"]')!;
    expect(card).toBeTruthy();
    expect(card.textContent).toContain("Your learning supports couldn't be loaded right now");
    expect(card.textContent).toContain("nothing was marked wrong");
    expect(view.container.querySelector('[data-testid="proctor-connection-lost"]')).toBeNull();

    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-access-context-retry"]') as HTMLButtonElement).click();
    });
    await flush();

    expect(startCalls).toBe(2);
    expect(view.container.textContent).toContain("Which picture shows 1/2 shaded?");
    view.unmount();
  });
});
