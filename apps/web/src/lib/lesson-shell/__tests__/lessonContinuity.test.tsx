// @vitest-environment jsdom
/**
 * RT D1 — learner continuity bindings in useLessonSession (F06c item 1 +
 * the honest sync/profile/resume states). The REAL hook against a mocked
 * transport. Pins:
 *
 *  1. F06c: the agent open body carries EXACTLY what this client genuinely
 *     knows — learnerId, tutorKey, lessonRunId. No consent boolean, grade
 *     band or delivery level is ever fabricated client-side.
 *  2. F06a: the open response's typed profileState lands on the view;
 *     an unknown/junk value stays null (never an invented "usable").
 *  3. Resume RESTORES shellState — stepIndex, stars, masteryStart — from
 *     the server payload; a resumed lesson never restarts at zero.
 *  4. The sync state is honest outbox truth: "synced" only over an empty
 *     durable outbox, "syncing" while entries are queued (updated through
 *     the outbox subscription), "offline" when connectivity drops.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";

let outboxListener: (() => void) | null = null;
let pendingCount = 0;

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
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

import { useLessonSession } from "../useLessonSession";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const ok = <T,>(data: T) => ({ status: "success" as const, data });

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova" });
  return null;
}

let host: HTMLDivElement;
let root: Root;

const READY = {
  status: "ready",
  sessionId: "sess-1",
  lesson,
  stepIndex: 0,
  agentic: { available: true, sessionRoute: "/api/tutor/agent/session" },
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  pendingCount = 0;
  outboxListener = null;
  api.prepareLessonShell.mockResolvedValue(ok(READY));
  api.getLessonShellTaskSupportState.mockResolvedValue(ok({}));
  api.dual.mockResolvedValue({ status: "error", error: { code: "unavailable" } });
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue({ sent: 0, kept: 0 });
  api.pendingLessonShellEventCount.mockImplementation(() => pendingCount);
  api.subscribeLessonShellOutbox.mockImplementation((listener: () => void) => {
    outboxListener = listener;
    return () => {
      outboxListener = null;
    };
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

async function mount() {
  await act(async () => {
    root.render(<Harness />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("Discovery review failures from tutor operations", () => {
  it("turns an agent-session start hold into the shared learner gate", async () => {
    api.openAgentSession.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
    });
    await mount();

    expect(view.status).toBe("error");
    expect(view.errorCode).toBe("discovery_hold");
  });
});

describe("representation version and response-method acknowledgements", () => {
  it("uses the session reread's quarantine-probed content version when prepare omitted it", async () => {
    api.prepareLessonShell.mockResolvedValue(ok({ ...READY, planVersion: 3 }));
    api.getLessonShellTaskSupportState.mockResolvedValue(ok({ planVersion: 3, contentVersion: "served-digest" }));
    await mount();
    expect(api.getLessonShellTaskSupportState).toHaveBeenCalledWith("sess-1");
    expect(view.planVersion).toBe(3);
    expect(view.contentVersion).toBe("served-digest");
  });
  it("does not bind the session reread when plan versions disagree", async () => {
    api.prepareLessonShell.mockResolvedValue(ok({ ...READY, planVersion: 3 }));
    api.getLessonShellTaskSupportState.mockResolvedValue(ok({ planVersion: 4, contentVersion: "different" }));
    await mount();
    expect(view.contentVersion).toBeNull();
    expect(view.planVersion).toBe(3);
  });
  it("leaves content version unknown if the session reread fails", async () => {
    api.prepareLessonShell.mockResolvedValue(ok({ ...READY, planVersion: 3 }));
    api.getLessonShellTaskSupportState.mockRejectedValueOnce(new Error("offline"));
    await mount();
    expect(view.contentVersion).toBeNull();
  });
  it("does not change response method until a matching acknowledgement", async () => {
    let resolve!: (value: unknown) => void;
    api.setLessonShellResponseMethod.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    api.prepareLessonShell.mockResolvedValue(ok({ ...READY, responseMethod: "tap" }));
    await mount();
    let pending!: Promise<void>;
    act(() => { pending = view.setResponseMethod("voice"); });
    expect(view.responseMethod).toBe("tap");
    await act(async () => { resolve(ok({ accepted: true, method: "voice" })); await pending; });
    expect(view.responseMethod).toBe("voice");
    expect(view.responseMethodSaved).toBe(true);
    api.setLessonShellResponseMethod.mockResolvedValueOnce(ok({ accepted: false, method: "type" }));
    await act(async () => { await view.setResponseMethod("type"); });
    expect(view.responseMethod).toBe("voice");
    expect(view.responseMethodSaved).toBe(false);
    api.setLessonShellResponseMethod.mockResolvedValueOnce(ok({ accepted: true, method: "tap" }));
    await act(async () => { await view.setResponseMethod("type"); });
    expect(view.responseMethod).toBe("voice");
    expect(view.responseMethodSaved).toBe(false);
    api.setLessonShellResponseMethod.mockRejectedValueOnce(new Error("offline"));
    await act(async () => { await view.setResponseMethod("type"); });
    expect(view.responseMethod).toBe("voice");
    expect(view.responseMethodSaved).toBe(false);
  });
});

describe("F06c item 1 — the open body is only what the client knows", () => {
  it("sends exactly {learnerId, tutorKey, lessonRunId}: no fabricated consents/levels", async () => {
    await mount();
    expect(api.openAgentSession).toHaveBeenCalledTimes(1);
    const [route, body] = api.openAgentSession.mock.calls[0] as [string, Record<string, unknown>];
    expect(route).toBe("/api/tutor/agent/session");
    expect(body).toEqual({ learnerId: "l1", tutorKey: "nova", lessonRunId: "sess-1" });
    expect(Object.keys(body).sort()).toEqual(["learnerId", "lessonRunId", "tutorKey"]);
  });
});

describe("F06a — profileState binding from the open response", () => {
  it("lands the server's typed state on the view", async () => {
    api.openAgentSession.mockResolvedValue(
      ok({ sessionId: "agent-1", tutorKey: "nova", profileState: "stale" }),
    );
    await mount();
    expect(view.agentProfileState).toBe("stale");
  });

  it("an absent or unrecognized value stays null — never an invented usable", async () => {
    api.openAgentSession.mockResolvedValue(
      ok({ sessionId: "agent-1", tutorKey: "nova", profileState: "shiny_new_state" }),
    );
    await mount();
    expect(view.agentProfileState).toBeNull();
  });

  it("a failed open leaves the state unknown, not claimed", async () => {
    api.openAgentSession.mockResolvedValue({
      status: "error" as const,
      error: { code: "SVC_503", message: "down" },
    });
    await mount();
    expect(view.agentProfileState).toBeNull();
  });

  it("profileRevision lands only for a usable profile with a numeric revision", async () => {
    api.openAgentSession.mockResolvedValue(
      ok({ sessionId: "agent-1", tutorKey: "nova", profileState: "usable", profileRevision: 3 }),
    );
    await mount();
    expect(view.agentProfileState).toBe("usable");
    expect(view.agentProfileRevision).toBe(3);
  });

  it("a non-usable profile never carries a revision claim, whatever the wire says", async () => {
    api.openAgentSession.mockResolvedValue(
      ok({ sessionId: "agent-1", tutorKey: "nova", profileState: "stale", profileRevision: 7 }),
    );
    await mount();
    expect(view.agentProfileRevision).toBeNull();
  });

  it("a usable profile without a numeric revision claims none", async () => {
    api.openAgentSession.mockResolvedValue(
      ok({ sessionId: "agent-1", tutorKey: "nova", profileState: "usable", profileRevision: null }),
    );
    await mount();
    expect(view.agentProfileRevision).toBeNull();
  });
});

describe("target language — serve truth only", () => {
  it("exposes the server-declared lesson target language", async () => {
    api.prepareLessonShell.mockResolvedValueOnce(
      ok({
        ...READY,
        languages: {
          uiLocale: "en",
          instructionLanguage: "en",
          targetLanguage: "es",
          responseLanguage: "en",
        },
      }),
    );
    await mount();
    expect(view.targetLanguage).toBe("es");
  });

  it("keeps the target unknown when the serve omits it", async () => {
    await mount();
    expect(view.targetLanguage).toBeNull();
  });
});

describe("curriculum context — server truth only", () => {
  it("binds the serve's persisted grounding, and says NOTHING when absent", async () => {
    api.prepareLessonShell.mockResolvedValueOnce(
      ok({
        ...READY,
        curriculum: {
          schoolingMode: null,
          deliveryMode: "general",
          curriculumSource: null,
          resolutionState: "degraded",
          degradation: { code: "no_school_pacing_plan", retryable: false, messageKey: "k" },
        },
      }),
    );
    await mount();
    expect(view.curriculumContext).toEqual({
      status: "general",
      reason: "no_school_pacing_plan",
      retryable: false,
      source: null,
    });

    // A payload without the block claims nothing either way.
    api.prepareLessonShell.mockResolvedValueOnce(ok(READY));
    await act(async () => {
      view.start();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(view.curriculumContext).toBeNull();
  });
});

describe("resume — restore, never restart", () => {
  it("offers the saved session, then restores stepIndex/stars/masteryStart on keep-going", async () => {
    api.prepareLessonShell.mockResolvedValueOnce(
      ok({
        status: "resume",
        resume: { sessionId: "sess-old", stepIndex: 4, lessonTitle: lesson.title, savedAt: "2026-09-18" },
      }),
    );
    await mount();
    expect(view.status).toBe("resumeOffer");
    expect(view.resume).toEqual({
      sessionId: "sess-old",
      stepIndex: 4,
      lessonTitle: lesson.title,
      savedAt: "2026-09-18",
    });

    // Keep going: the SAME start flow re-prepares with resumeSessionId and
    // the server's shellState comes back as the live progress.
    api.prepareLessonShell.mockResolvedValueOnce(
      ok({
        ...READY,
        sessionId: "sess-old",
        stepIndex: 4,
        shellState: { stars: 2, masteryStart: 40, masteryEst: 55, hintsUsed: 1, breaks: 1 },
      }),
    );
    await act(async () => {
      view.start({ resumeSessionId: "sess-old" });
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(api.prepareLessonShell).toHaveBeenLastCalledWith(
      expect.objectContaining({ resumeSessionId: "sess-old" }),
    );
    expect(view.status).toBe("inStep");
    expect(view.stepIndex).toBe(4);
    expect(view.stars).toBe(2);
    expect(view.masteryStart).toBe(40);
    expect(view.masteryEst).toBe(55);
    expect(view.breaks).toBe(1);
    expect(view.hintsUsedTotal).toBe(1);
  });
});

describe("sync state — honest outbox truth", () => {
  it("is synced over an empty queue, syncing while entries are queued, and back", async () => {
    await mount();
    expect(view.syncState).toBe("synced");

    // The durable outbox reports queued work through its subscription.
    pendingCount = 2;
    await act(async () => {
      outboxListener?.();
    });
    expect(view.syncState).toBe("syncing");

    // The flush drained it — only NOW is "synced" claimed again.
    pendingCount = 0;
    await act(async () => {
      outboxListener?.();
    });
    expect(view.syncState).toBe("synced");
  });

  it("offline wins whatever is queued, and recovers on reconnect", async () => {
    await mount();
    await act(async () => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(view.syncState).toBe("offline");
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(view.syncState).toBe("synced");
  });
});
