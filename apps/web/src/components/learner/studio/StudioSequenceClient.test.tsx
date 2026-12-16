// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudioSequenceClient } from "./StudioSequenceClient";

const { prepare, cachedReserve } = vi.hoisted(() => ({ prepare: vi.fn(), cachedReserve: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
vi.mock("@aivo/studio-slices/web", () => ({
  LessonSequenceScreen: ({ sequence }: { sequence: { title: string } }) => <div data-testid="served-sequence">{sequence.title}</div>,
  StudioStatusScreen: ({ status, retryable, onRetry, onBack, backLabel = "Back to Today" }: {
    status: string; retryable?: boolean; onRetry?: () => void; onBack?: () => void; backLabel?: string;
  }) => <main data-status={status}>
    <h1>{status === "error" ? "Let's get this ready" : "Opening your lesson"}</h1>
    {status === "error" && <p>Your work is saved. Try again, or go back to Today.</p>}
    {retryable && onRetry && <button onClick={onRetry}>Try again</button>}
    {onBack && <button onClick={onBack}>{backLabel}</button>}
  </main>,
}));
vi.mock("@aivo/studio-slices/core", async () => {
  const ReactModule = await import("react");
  return {
    createServedPorts: () => ({ host: {}, ports: {}, journey: {} }),
    StudioPracticeCoach: ReactModule.createContext(null),
  };
});
vi.mock("@/lib/studio-slices/api", () => ({
  createLessonStudioApi: () => ({ prepare, dispose: vi.fn() }),
}));
vi.mock("@/components/learner/DiscoveryHoldScreen", () => ({
  DiscoveryHoldScreen: () => <div data-testid="discovery-hold-screen">Discovery hold</div>,
}));
vi.mock("@/lib/offline/reserveServiceWorker", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/offline/reserveServiceWorker")>(),
  getCachedReserveEnvelopeFromWorker: cachedReserve,
}));

import { DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE, type LessonEnvelope } from "@aivo/lesson-studio/client";

function makeVerifiedEnvelope(title: string): LessonEnvelope {
  return {
    contract: "aivo.lesson-envelope.v1",
    envelopeId: "studio-seq-fixture",
    pipeline: "lesson_studio",
    theme: "standard",
    objective: { skillCode: "4.NF.B.3", title, targetGrade: "4" },
    deliveryLevel: "4",
    bridgeSkills: [],
    media: [],
    steps: [{ id: "step-1", stage: "practice", kind: "compose", prompt: "Show your thinking." }],
    learnerContextDigest: "identity-digest",
    renderProfile: { ...DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE },
    accommodationsApplied: [],
    gateReceipts: {
      runnerVersion: "test",
      evaluatedAt: "2026-12-16T00:00:00Z",
      allPassed: true,
      checks: [{ gateId: "participation", status: "passed", note: "" }],
      reviewVerdict: {
        verdictId: "v-1",
        reviewerModelId: "reviewer",
        reviewerModelFamily: "independent",
        generatorModelFamily: "generator",
        passed: true,
      },
    },
  };
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("web served Studio launch", () => {
  it("shows the Discovery hold screen instead of starting a blocked sequence", async () => {
    prepare.mockRejectedValue({ code: "discovery_review_required" });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="today-occurrence" unifiedStudioEnabled={false} />);
    expect(await screen.findByTestId("discovery-hold-screen")).toBeTruthy();
    expect(screen.queryByTestId("served-sequence")).toBeNull();
    expect(cachedReserve).not.toHaveBeenCalled();
  });

  it("prepares the explicit Today occurrence using the authenticated learner input (switch off)", async () => {
    prepare.mockResolvedValue({ sequence: { title: "Served sequence", steps: [{}] } });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="today-occurrence" unifiedStudioEnabled={false} />);
    await waitFor(() => expect(prepare).toHaveBeenCalledWith(
      { learnerId: "authenticated-learner", taskOccurrenceId: "today-occurrence" },
      expect.any(AbortSignal),
    ));
    expect((await screen.findByTestId("served-sequence")).textContent).toBe("Served sequence");
  });

  it("prepares the explicit Today occurrence through LearningStudioHost when NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO is on (E8)", async () => {
    prepare.mockResolvedValue({
      sequence: { title: "Served sequence", steps: [{}] },
      envelope: makeVerifiedEnvelope("Served sequence"),
    });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="today-occurrence" unifiedStudioEnabled />);
    await waitFor(() => expect(prepare).toHaveBeenCalledWith(
      { learnerId: "authenticated-learner", taskOccurrenceId: "today-occurrence" },
      expect.any(AbortSignal),
    ));
    expect(await screen.findByTestId("studio-envelope-host")).toBeTruthy();
    expect((await screen.findByTestId("served-sequence")).textContent).toBe("Served sequence");
  });

  it("includes the assignment launch pins when present", async () => {
    prepare.mockResolvedValue({ sequence: { title: "Assigned sequence", steps: [{}] } });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="assignment-occurrence" assignmentId="assignment-id" expectedGenerationId="generation-held" unifiedStudioEnabled={false} />);
    await waitFor(() => expect(prepare).toHaveBeenCalledWith(
      { learnerId: "authenticated-learner", assignmentId: "assignment-id", occurrenceId: "assignment-occurrence", expectedGenerationId: "generation-held" },
      expect.any(AbortSignal),
    ));
  });

  it("shows the exact recovery copy and offers retry only for retryable typed errors (switch off)", async () => {
    prepare.mockRejectedValueOnce({ state: { retryable: true } }).mockResolvedValueOnce({ sequence: { title: "Retry succeeded", steps: [{}] } });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="today-occurrence" unifiedStudioEnabled={false} />);
    expect(await screen.findByRole("heading", { name: "Let's get this ready" })).toBeTruthy();
    expect(screen.getByText("Your work is saved. Try again, or go back to Today.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect((await screen.findByTestId("served-sequence")).textContent).toBe("Retry succeeded");
  });

  it("shows the exact recovery copy and retries through LearningStudioHost when NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO is on (E8)", async () => {
    prepare
      .mockRejectedValueOnce({ state: { retryable: true } })
      .mockResolvedValueOnce({
        sequence: { title: "Retry succeeded", steps: [{}] },
        envelope: makeVerifiedEnvelope("Retry succeeded"),
      });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="today-occurrence" unifiedStudioEnabled />);
    expect(await screen.findByRole("heading", { name: "Let's get this ready" })).toBeTruthy();
    expect(screen.getByText("Your work is saved. Try again, or go back to Today.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("studio-envelope-host")).toBeTruthy();
    expect((await screen.findByTestId("served-sequence")).textContent).toBe("Retry succeeded");
  });

  it("does not offer retry for a non-retryable contract error", async () => {
    prepare.mockRejectedValue({ state: { retryable: false } });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="today-occurrence" unifiedStudioEnabled={false} />);
    expect(await screen.findByRole("heading", { name: "Let's get this ready" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("opens a reserve claim directly without preparing a live occurrence", async () => {
    cachedReserve.mockResolvedValue({
      learnerId: "authenticated-learner", tenantId: "tenant", reserveItemId: "reserve-1", envelopeId: "envelope-1",
      tutorSlug: "nova", objectiveId: "math-addition", gradeTarget: "4", deliveryLevel: "4",
      title: "Saved lesson", learnerContextDigest: "identity-digest",
      steps: [{ id: "welcome", kind: "welcome", prompt: "Ready?" }],
      accommodationsApplied: [], gateReceipts: { allPassed: true },
      createdAt: new Date().toISOString(),
    });
    render(<StudioSequenceClient learnerId="authenticated-learner" tenantId="tenant" occurrenceId="offline-reserve" unifiedStudioEnabled={false} />);
    expect(await screen.findByTestId("studio-offline-reserve-banner")).toBeTruthy();
    expect(cachedReserve).toHaveBeenCalledWith({
      learnerId: "authenticated-learner", tenantId: "tenant", claimId: expect.any(String),
    });
    expect(prepare).not.toHaveBeenCalled();
  });
});
