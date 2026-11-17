// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ProtectedJournalStorage } from "@aivo/stage-runtime/learner";
import { useLearnerStageSession } from "@/lib/lesson-shell/useLearnerStageSession";
import { LearnerStageHostFrame } from "./LearnerStageHost";
import { LessonShellClient } from "../lesson-shell/LessonShellClient";
import enMessages from "../../../../messages/en.json";
import fixture from "./structural-return.fixture.json";

vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: (ns: string) => {
  const t = (key: string) => `${ns}.${key}`.split(".").reduce<unknown>((value, part) => value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined, enMessages) ?? key;
  t.raw = t;
  return t;
} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/useSpeech", () => ({ useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), supported: false }), useSpeechRecognition: () => ({ supported: false }) }));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({ useLearnerAccessibilityProfile: () => null, useLearnerReadingPrefs: () => ({}) }));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({ useStageSound: () => ({ cue: vi.fn(), muted: true, toggle: vi.fn() }) }));
vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
const api = vi.hoisted(() => ({ prepareLessonShell: vi.fn(), listLessonShellTutors: vi.fn(), answerLessonShellStep: vi.fn(), adaptLessonShell: vi.fn(), sendLessonShellEventDurable: vi.fn(), flushLessonShellEventOutbox: vi.fn(), openAgentSession: vi.fn(), getLessonShellTaskSupportState: vi.fn() }));
const flags = vi.hoisted(() => ({ getLearnerStageEnabled: vi.fn() }));
vi.mock("@/lib/api/lesson-shell", async (original) => ({ ...await original(), ...api }));
vi.mock("@/lib/api/learner-stage", () => flags);
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });
const records = new Map<string, string>();
const storage: ProtectedJournalStorage = { encrypted: true, getItem: async (key) => records.get(key) ?? null, setItem: async (key, value) => { records.set(key, value); }, removeItem: async (key) => { records.delete(key); }, withLock: async (_key, work) => work() };
let view: ReturnType<typeof useLearnerStageSession>;
let ids: string[];
const commandId = () => ids.shift()!;
function useSession(options: Parameters<typeof useLearnerStageSession>[0]) {
  view = useLearnerStageSession({ ...options, protectedJournalStorage: storage, commandId });
  return view;
}
const ok = (data: unknown) => ({ status: "success", data });
it.each([false, true])("retains Bar B across the captured structural Return (stage-config transition: %s)", async (transition) => {
  window.localStorage.clear();
  records.clear();
  ids = [fixture.hint.request.requestId, fixture.wrong.request.clientEventId, fixture.representation.request.requestId];
  const intervals = vi.spyOn(window, "setInterval");
  flags.getLearnerStageEnabled.mockResolvedValue(true);
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
  api.openAgentSession.mockResolvedValue({ status: "error" });
  api.getLessonShellTaskSupportState.mockResolvedValue(ok({}));
  api.prepareLessonShell.mockResolvedValue(ok(fixture.prepare.response));
  let release!: () => void;
  const continuation = new Promise<void>((resolve) => { release = resolve; });
  api.answerLessonShellStep.mockImplementation(async (_id, body) => {
    if (body.stepId === "n3") return ok(fixture.wrong.response);
    expect(body.stepId).toBe(fixture.continuation.request.stepId);
    expect(body.response).toEqual(fixture.continuation.request.response);
    await continuation;
    return ok(fixture.continuation.response);
  });
  api.adaptLessonShell.mockResolvedValueOnce(ok(fixture.hint.response)).mockResolvedValueOnce(ok(fixture.representation.response));
  render(<LessonShellClient learnerId="learner" tutorSlug="nova" scoringActor={{ actorId: "account", tenantId: "tenant" }} learnerStageV1 useSession={useSession} StageFrame={LearnerStageHostFrame} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Bar B" })).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Bar B" }));
  const host = screen.getByTestId("learner-stage-runtime");
  await act(async () => { view.stagePresentation!.requestSupport(); });
  await waitFor(() => expect(view.stagePresentation!.state.phase).toBe("walkthrough"));
  fireEvent.click(screen.getByRole("button", { name: "Replay" }));
  fireEvent.click(screen.getByRole("button", { name: "Return to my answer" }));
  expect(screen.getByRole("button", { name: "Bar B" }).getAttribute("aria-pressed")).toBe("true");
  await act(async () => { await view.stagePresentation!.submit(); });
  expect(api.answerLessonShellStep.mock.calls[0][1].response).toEqual(fixture.wrong.request.response);
  expect(screen.getByRole("button", { name: "Bar B" }).getAttribute("aria-pressed")).toBe("true");
  await act(async () => { view.stagePresentation!.requestSupport(); });
  await waitFor(() => expect(view.stagePresentation!.state.activePatch?.support).toBe("representation"));
  expect(view.step?.kind).toBe("teach");
  expect(api.adaptLessonShell.mock.calls.map((call) => call[1])).toEqual([fixture.hint.request, fixture.representation.request]);
  expect(screen.getByRole("button", { name: "Bar B" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Replay" }));
  fireEvent.click(screen.getByRole("button", { name: "Return to my answer" }));
  await waitFor(() => expect(view.stagePresentation!.returning).toBe(true));
  expect(screen.getByTestId("stage-submit").getAttribute("aria-disabled")).toBe("true");
  if (transition) {
    const poll = intervals.mock.calls.find((call) => call[1] === 30_000)![0] as () => void;
    for (const config of fixture.stageConfig) {
      flags.getLearnerStageEnabled.mockResolvedValue(config.learnerStageV1);
      await act(async () => { poll(); });
    }
    expect(view.stagePresentation!.eligible).toBe(true);
    expect(view.stagePresentation!.state.phase).toBe("working");
  }
  const beforeReturn = screen.getByTestId("learner-stage-runtime");
  expect(screen.getByTestId("learner-stage-runtime")).toBe(beforeReturn);
  await act(async () => { release(); await continuation; });
  await waitFor(() => expect(view.step?.id).toBe("n3"));
  await waitFor(() => expect(view.stagePresentation!.returning).toBe(false));
  expect(screen.getByTestId("learner-stage-runtime")).toBe(beforeReturn);
  if (!transition) expect(beforeReturn).toBe(host);
  expect(screen.getByRole("button", { name: "Bar B" }).getAttribute("aria-pressed")).toBe("true");
  expect(view.stagePresentation!.state.snapshot?.ref).toEqual({ sessionId: fixture.prepare.response.sessionId, problemId: "n3", revision: 1 });
});
