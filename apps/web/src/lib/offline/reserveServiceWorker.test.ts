// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { validateEnvelopeForRendering } from "@aivo/lesson-studio/client";
import {
  flushWebReserveResponses,
  purgeLearnerReserveInWorker,
  queueWebReserveResponse,
  reserveEnvelopeToLessonEnvelope,
  type WebReserveEnvelope,
} from "./reserveServiceWorker";

function sampleReserveEnvelope(overrides: Partial<WebReserveEnvelope> = {}): WebReserveEnvelope {
  return {
    envelopeId: "env-offline-1",
    reserveItemId: "44444444-4444-4444-8444-444444444441",
    tenantId: "11111111-1111-4111-8111-111111111111",
    learnerId: "33333333-3333-4333-8333-333333333333",
    tutorSlug: "nova",
    subject: "math",
    objectiveId: "MATH.4.NF.A.1",
    deliveryLevel: "grade-4",
    gradeTarget: "grade-4",
    learnerContextDigest: "ctx-digest-123",
    title: "Equivalent Fractions Offline",
    steps: [
      {
        id: "step-1",
        stage: "practice",
        kind: "mark",
        prompt: "Which fraction equals 1/2?",
        choices: ["2/4", "1/3", "3/4"],
      },
    ],
    accommodationsApplied: ["read_aloud", "extended_time"],
    gateReceipts: {
      readability: { passed: true },
      grounding: { passed: true },
      safety: { passed: true },
      accommodations: { passed: true },
      disclosure: { passed: true },
      allPassed: true,
    },
    createdAt: "2026-11-27T10:00:00.000Z",
    expiresAt: "2026-12-04T10:00:00.000Z",
    ...overrides,
  };
}

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("WS6 — Web offline reserve projection, response queue, flush, and sign-out purge", () => {
  it("projects a verified WebReserveEnvelope to a canonical LessonEnvelope passing validateEnvelopeForRendering", () => {
    const studioEnv = reserveEnvelopeToLessonEnvelope(sampleReserveEnvelope());
    const verdict = validateEnvelopeForRendering(studioEnv);
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.envelope.envelopeId).toBe("env-offline-1");
      expect(verdict.envelope.renderProfile.readAloudAuto).toBe(true);
      expect(verdict.envelope.renderProfile.extraWaitTime).toBe(true);
      expect(verdict.envelope.steps[0]?.choices?.map((c) => c.label)).toEqual(["2/4", "1/3", "3/4"]);
    }
  });

  it("refuses projection when gateReceipts.allPassed is false", () => {
    const bad = reserveEnvelopeToLessonEnvelope(
      sampleReserveEnvelope({
        gateReceipts: { allPassed: false, safety: { passed: false } },
      }),
    );
    const verdict = validateEnvelopeForRendering(bad);
    expect(verdict.ok).toBe(false);
  });

  it("queues offline reserve responses, flushes them on reconnect, and purges them on sign-out", async () => {
    const learnerId = "33333333-3333-4333-8333-333333333333";
    queueWebReserveResponse({
      learnerId,
      envelopeId: "env-offline-1",
      reserveItemId: "44444444-4444-4444-8444-444444444441",
      tutorSlug: "nova",
      stepId: "step-1",
      response: { selected: "2/4" },
      completed: true,
    });

    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const flushed = await flushWebReserveResponses(learnerId);
    expect(flushed).toBe(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/learning/api/learning/lesson-reserve/responses",
      expect.objectContaining({ method: "POST" }),
    );
    // Queue is empty after flush.
    expect(await flushWebReserveResponses(learnerId)).toBe(0);

    // Queue another item and verify sign-out purge wipes it before upload.
    queueWebReserveResponse({
      learnerId,
      envelopeId: "env-offline-1",
      reserveItemId: "44444444-4444-4444-8444-444444444441",
      tutorSlug: "nova",
      stepId: "step-2",
      response: { selected: "3/6" },
      completed: false,
    });
    await purgeLearnerReserveInWorker(learnerId, null);
    expect(await flushWebReserveResponses(learnerId)).toBe(0);
  });
});
