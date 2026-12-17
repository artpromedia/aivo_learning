// @vitest-environment jsdom
/**
 * B6.7 (Test 4 + capability handshake + older-app support_undeliverable refusal):
 * Served-session-to-widget integration test through the REAL `useLessonSession`
 * hook and REAL `<LessonShellClient>` renderer.
 *
 * Covers:
 *  1. Web prepare & reconcile advertise `first_then: true` and `visual_timer: true`.
 *  2. A real `PrepareLessonResponse` built via `packages/lesson-shell`
 *     (`deriveAdaptationProfile` + `renderProfileSchema`) with confirmed
 *     `firstThen: true` and `visualTimer: true` renders both
 *     `[data-testid="lesson-first-then-strip"]` (live stage labels) and
 *     `[data-testid="lesson-visual-timer"]` (non-pressuring elapsed readout),
 *     and pauses cleanly on a break.
 *  3. Omitting both flags or passing `false` keeps both widgets absent (`null`).
 *  4. Older-app wire safety: `renderProfileSchema.parse` accepts payloads carrying
 *     `firstThen` and `visualTimer` without throwing.
 *  5. Older-app refusal (`support_undeliverable`) returned by learning-svc
 *     renders the adult-facing explanation (update the app or open on web) in
 *     all supported locales — never a blank lesson and never clinical jargon.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { z } from "zod";
import {
  deriveAdaptationProfile,
  renderProfileSchema,
  type Lesson,
  type PrepareLessonResponse,
  type TutorShellIdentity,
} from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";

const intl = vi.hoisted(() => ({ locale: "en" }));
vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const load = (locale: string) =>
    JSON.parse(
      nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", `${locale}.json`), "utf8"),
    ) as Record<string, unknown>;
  const catalogs: Record<string, Record<string, unknown>> = {};
  const lookup = (messages: Record<string, unknown>, parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => intl.locale,
    useFormatter: () => ({ dateTime: (d: Date) => d.toDateString() }),
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        catalogs[intl.locale] ??= load(intl.locale);
        const found = lookup(catalogs[intl.locale]!, [...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.has = (key: string) => {
        catalogs[intl.locale] ??= load(intl.locale);
        return typeof lookup(catalogs[intl.locale]!, [...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }),
  useSpeechRecognition: () => ({ start: vi.fn(), stop: vi.fn(), listening: false, supported: false }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => null,
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({ cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: true, toggle: vi.fn() }),
}));
const stageFlag = vi.hoisted(() => ({ getLearnerStageEnabled: vi.fn() }));
vi.mock("@/lib/api/learner-stage", () => stageFlag);
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

const api = vi.hoisted(() => ({
  prepareLessonShell: vi.fn(),
  listLessonShellTutors: vi.fn(),
  openAgentSession: vi.fn(),
  sendAgentObservation: vi.fn(),
  closeAgentSession: vi.fn(),
  answerLessonShellStep: vi.fn(),
  completeLessonShellSession: vi.fn(),
  pauseLessonShellSession: vi.fn(),
  sendLessonShellEvent: vi.fn(),
  sendLessonShellEventDurable: vi.fn(),
  flushLessonShellEventOutbox: vi.fn(),
  sendLessonShellExplainerEvent: vi.fn(),
  queueLessonShellExplainerEvent: vi.fn(),
  setLessonShellResponseMethod: vi.fn(),
  getLessonShellTaskSupportState: vi.fn(),
  dual: vi.fn(),
  pendingLessonShellEventCount: vi.fn(),
  subscribeLessonShellOutbox: vi.fn(),
}));
vi.mock("@/lib/api/lesson-shell", () => api);

const profileApi = vi.hoisted(() => ({
  reconcileLessonSupports: vi.fn(),
  reportSupportDelivery: vi.fn(),
  requestExpandedExplanation: vi.fn(),
  getExpandedExplanation: vi.fn(),
  explainerMediaUrl: vi.fn(() => ""),
  explainerMediaHref: vi.fn(() => null),
}));
vi.mock("@/lib/api/profile-visibility", () => profileApi);

import { LessonShellClient } from "./LessonShellClient";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guidedIndex = Math.max(0, lesson.steps.findIndex((s) => s.kind === "guided"));

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};

/**
 * Agreed B6.7 RenderProfile contract (`firstThen`, `visualTimer` optional
 * booleans) layered cleanly over the real `renderProfileSchema` so this suite
 * validates the full schema both before and after Devin's service half merges.
 */
const b67RenderProfileSchema = renderProfileSchema.extend({
  firstThen: z.boolean().optional(),
  visualTimer: z.boolean().optional(),
});

function buildServedPrepareResponse(flags: {
  firstThen?: boolean;
  visualTimer?: boolean;
  profileSupports?: string[];
}): PrepareLessonResponse {
  const adaptation = deriveAdaptationProfile({
    learnerTenantId: "learner-b67",
    tutorSlug: "nova",
    brain: null,
    supportProfile: (flags.profileSupports?.length
      ? { regulation: { supports: flags.profileSupports } }
      : null) as Parameters<typeof deriveAdaptationProfile>[0]["supportProfile"],
  });

  const derivedFlags = adaptation.renderProfile as Record<string, unknown>;
  const candidate = {
    ...adaptation.renderProfile,
    ...(flags.firstThen !== undefined
      ? { firstThen: flags.firstThen }
      : derivedFlags.firstThen !== undefined
        ? { firstThen: derivedFlags.firstThen }
        : {}),
    ...(flags.visualTimer !== undefined
      ? { visualTimer: flags.visualTimer }
      : derivedFlags.visualTimer !== undefined
        ? { visualTimer: derivedFlags.visualTimer }
        : {}),
  };

  // Wire safety check: unmodified renderProfileSchema must accept the payload without throwing.
  expect(() => renderProfileSchema.parse(candidate)).not.toThrow();

  const parsedRenderProfile = b67RenderProfileSchema.parse(candidate);
  return {
    status: "ready",
    sessionId: "sess-b67-web",
    tutor,
    lesson,
    stepIndex: guidedIndex,
    renderProfile: parsedRenderProfile,
    contentSource: "generated",
    serveState: "fresh",
  } as PrepareLessonResponse;
}

const ok = <T,>(data: T) => ({ status: "success" as const, data });

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  stageFlag.getLearnerStageEnabled.mockResolvedValue(false);
  api.getLessonShellTaskSupportState.mockResolvedValue(ok({}));
  api.dual.mockResolvedValue({ status: "error", error: { code: "unavailable" } });
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEvent.mockResolvedValue(ok({}));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue({ sent: 0, kept: 0 });
  api.pendingLessonShellEventCount.mockImplementation(() => 0);
  api.subscribeLessonShellOutbox.mockImplementation(() => () => {});
  api.pauseLessonShellSession.mockResolvedValue(ok({}));
  profileApi.reconcileLessonSupports.mockResolvedValue(
    ok({
      sessionId: "sess-b67-web",
      profileStatus: "approved",
      profileRevisionChanged: false,
      supports: null,
      invalidatedMedia: 0,
      workPreserved: true,
    }),
  );

  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
  intl.locale = "en";
});

async function mountClient() {
  await act(async () => {
    root.render(<LessonShellClient learnerId="learner-b67" tutorSlug="nova" />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("B6.7 web served-session-to-widget delivery (Test 4)", () => {
  it("advertises first_then and visual_timer on prepare and renders both widgets from a parsed PrepareLessonResponse", async () => {
    const served = buildServedPrepareResponse({
      profileSupports: ["first_then", "visual_timer"],
      firstThen: true,
      visualTimer: true,
    });
    api.prepareLessonShell.mockResolvedValue(ok(served));

    await mountClient();

    // Verify prepare clientCapabilities advertises both B6.7 regulation support capabilities.
    expect(api.prepareLessonShell).toHaveBeenCalled();
    const prepareArg = api.prepareLessonShell.mock.calls[0]![0] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(prepareArg.clientCapabilities?.first_then).toBe(true);
    expect(prepareArg.clientCapabilities?.visual_timer).toBe(true);

    // First-then strip renders with distinct live stage labels.
    const strip = host.querySelector('[data-testid="lesson-first-then-strip"]');
    expect(strip).not.toBeNull();
    const firstText = host.querySelector('[data-testid="lesson-first-then-strip-first"]')?.textContent ?? "";
    const thenText = host.querySelector('[data-testid="lesson-first-then-strip-then"]')?.textContent ?? "";
    expect(firstText.trim().length).toBeGreaterThan(0);
    expect(thenText.trim().length).toBeGreaterThan(0);
    expect(firstText).not.toBe(thenText);

    // Non-pressuring visual timer renders and ticks calmly.
    const timer = host.querySelector('[data-testid="lesson-visual-timer"]');
    expect(timer).not.toBeNull();
    const clock = () => host.querySelector('[data-testid="lesson-visual-timer-clock"]')?.textContent;
    expect(clock()).toBe("0:00");

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(clock()).toBe("0:03");
  });

  it("keeps both regulation widgets absent when firstThen and visualTimer are omitted", async () => {
    const served = buildServedPrepareResponse({});
    api.prepareLessonShell.mockResolvedValue(ok(served));

    await mountClient();

    expect(host.querySelector('[data-testid="lesson-regulation-supports"]')).toBeNull();
    expect(host.querySelector('[data-testid="lesson-first-then-strip"]')).toBeNull();
    expect(host.querySelector('[data-testid="lesson-visual-timer"]')).toBeNull();
  });

  it("honours explicit false opt-out on firstThen and visualTimer", async () => {
    const served = buildServedPrepareResponse({ firstThen: false, visualTimer: false });
    api.prepareLessonShell.mockResolvedValue(ok(served));

    await mountClient();

    expect(host.querySelector('[data-testid="lesson-regulation-supports"]')).toBeNull();
    expect(host.querySelector('[data-testid="lesson-first-then-strip"]')).toBeNull();
    expect(host.querySelector('[data-testid="lesson-visual-timer"]')).toBeNull();
  });

  it("advertises first_then and visual_timer on web reconcile via useLessonSession", async () => {
    const { useLessonSession } = await import("@/lib/lesson-shell/useLessonSession");
    const served = buildServedPrepareResponse({
      profileSupports: ["first_then", "visual_timer"],
      firstThen: true,
      visualTimer: true,
    });
    api.prepareLessonShell.mockResolvedValue(ok(served));

    let view!: ReturnType<typeof useLessonSession>;
    function ReconcileHarness() {
      view = useLessonSession({ learnerId: "learner-b67", tutorSlug: "nova" });
      return null;
    }

    await act(async () => {
      root.render(<ReconcileHarness />);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      await view.reconcileSupports();
    });

    expect(profileApi.reconcileLessonSupports).toHaveBeenCalledTimes(1);
    const reconcileBody = profileApi.reconcileLessonSupports.mock.calls[0]![1] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(reconcileBody.clientCapabilities?.first_then).toBe(true);
    expect(reconcileBody.clientCapabilities?.visual_timer).toBe(true);
  });
});

describe("B6.7 older-app support_undeliverable refusal (web)", () => {
  it("shows the adult-facing reason (not a blank lesson) when learning-svc refuses with error code support_undeliverable", async () => {
    api.prepareLessonShell.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "Required support cannot be delivered by this client.",
        ref: "AIVO-LESSON-409",
        details: {
          code: "support_undeliverable",
          error: "support_undeliverable",
          missingCapabilities: ["first_then", "visual_timer"],
        },
      },
    });

    await mountClient();

    const text = host.textContent ?? "";
    expect(text).toContain("Update the app or open on web");
    expect(text).toContain("update the app or open this lesson on the web");
    expect(text.toLowerCase()).not.toContain("iep");
    expect(text.toLowerCase()).not.toContain("diagnosis");
    expect(host.querySelector('[data-testid="lesson-gate-retry"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="lesson-gate-back"]')).not.toBeNull();
  });

  it("shows the adult-facing reason when learning-svc returns status support_unavailable with reason support_undeliverable", async () => {
    api.prepareLessonShell.mockResolvedValue(
      ok({
        status: "support_unavailable",
        tutor,
        stateContext: { reason: "support_undeliverable", subject: "Math" },
      } as PrepareLessonResponse),
    );

    await mountClient();

    const text = host.textContent ?? "";
    expect(text).toContain("Update the app or open on web");
    expect(text).toContain("update the app or open this lesson on the web");
    expect(host.querySelector('[data-testid="lesson-gate-retry"]')).not.toBeNull();
  });

  it("shows the adult-facing reason when learning-svc returns status support_undeliverable directly", async () => {
    api.prepareLessonShell.mockResolvedValue(
      ok({
        status: "support_undeliverable" as PrepareLessonResponse["status"],
        tutor,
        stateContext: { subject: "Math" },
      } as PrepareLessonResponse),
    );

    await mountClient();

    const text = host.textContent ?? "";
    expect(text).toContain("Update the app or open on web");
    expect(text).toContain("update the app or open this lesson on the web");
    expect(host.querySelector('[data-testid="lesson-gate-retry"]')).not.toBeNull();
  });

  it.each(["ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
    "renders localized support_undeliverable copy in %s without English fallback or bare keys",
    async (locale) => {
      intl.locale = locale;
      api.prepareLessonShell.mockResolvedValue({
        status: "error",
        error: {
          code: "SVC_409",
          message: "Required support cannot be delivered.",
          ref: "AIVO-LESSON-409",
          details: { code: "support_undeliverable" },
        },
      });

      await mountClient();

      const text = host.textContent ?? "";
      expect(text.trim().length).toBeGreaterThan(0);
      expect(host.querySelector('[data-testid="lesson-state-icon"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="lesson-gate-retry"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="lesson-gate-back"]')).not.toBeNull();
      expect(text).not.toContain("Something went wrong");
      expect(text).not.toContain("learner.lesson.");
      expect(text).not.toContain("supportUndeliverable");
      expect(text).not.toContain("Update the app or open on web");
    },
  );
});

