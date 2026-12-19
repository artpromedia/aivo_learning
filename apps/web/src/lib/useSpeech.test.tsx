// @vitest-environment jsdom
/**
 * useSpeechRecognition — the error channel.
 *
 * The hook used to do `rec.onerror = () => setListening(false)`, throwing the
 * browser's reason away. A refused microphone permission then looked exactly
 * like a normal stop, so the only ways a UI could show a "mic denied" state
 * were to guess or to fake it — and a faked permission state is a fabricated
 * state (AIVO-P1-14 territory). These tests pin the real reason reaching the
 * caller, and pin that nothing else in the return shape moved.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useSpeechRecognition } from "./useSpeech";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface FakeRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e?: { error?: unknown }) => void) | null;
}

let instances: FakeRecognition[] = [];
let abortedInstances: FakeRecognition[] = [];
let startThrows = false;
let policyAllowed = true;
let policyLanguage: string | null = "es-MX";

function installFakeRecognition() {
  class Fake implements FakeRecognition {
    lang = "";
    interimResults = false;
    continuous = false;
    onresult: FakeRecognition["onresult"] = null;
    onend: FakeRecognition["onend"] = null;
    onerror: FakeRecognition["onerror"] = null;
    onstart: FakeRecognition["onstart"] = null;
    start() {
      if (startThrows) throw new Error("InvalidStateError");
      this.onstart?.();
    }
    stop() {}
    abort() {
      abortedInstances.push(this);
    }
    constructor() {
      instances.push(this);
    }
  }
  (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = Fake;
}

type Hook = ReturnType<typeof useSpeechRecognition>;

let container: HTMLDivElement;
let root: Root;
let hook: Hook;
let transcripts: string[];

function Probe({ lang, turnId = "turn-1" }: { lang?: string; turnId?: string }) {
  hook = useSpeechRecognition((text) => transcripts.push(text), {
    sessionId: "session-1",
    turnId,
    captureEnabled: true,
    locale: lang,
  });
  return null;
}

function HomeworkProbe({
  problemIndex,
  captureEnabled = true,
}: {
  problemIndex: number;
  captureEnabled?: boolean;
}) {
  hook = useSpeechRecognition((text) => transcripts.push(text), {
    captureEnabled,
    captureContext: {
      kind: "homework",
      homeworkSessionId: "homework-session-1",
      problemIndex,
    },
  });
  return null;
}

async function renderProbe(lang?: string, turnId = "turn-1") {
  await act(async () => {
    root.render(<Probe lang={lang} turnId={turnId} />);
  });
  await act(async () => {
    await vi.waitFor(() => expect(hook.policy?.responseLanguage).toBe(policyLanguage));
  });
}

async function renderHomeworkProbe(problemIndex: number, captureEnabled = true) {
  await act(async () => {
    root.render(
      <HomeworkProbe
        problemIndex={problemIndex}
        captureEnabled={captureEnabled}
      />,
    );
  });
  if (captureEnabled) {
    await act(async () => {
      await vi.waitFor(() => expect(hook.policy?.responseLanguage).toBe(policyLanguage));
    });
  }
}

async function mount(lang?: string, turnId?: string) {
  await renderProbe(lang, turnId);
}

beforeEach(() => {
  instances = [];
  abortedInstances = [];
  transcripts = [];
  startThrows = false;
  policyAllowed = true;
  policyLanguage = "es-MX";
  installFakeRecognition();
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ allowed: policyAllowed, responseLanguage: policyLanguage }),
  })));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useSpeechRecognition — return shape", () => {
  it("keeps the original fields (start/stop/listening/supported) — additive change only", async () => {
    await mount();
    expect(typeof hook.start).toBe("function");
    expect(typeof hook.stop).toBe("function");
    expect(hook.listening).toBe(false);
    expect(hook.supported).toBe(true);
    // …and adds the reason channel, quiet until something actually happens.
    expect(hook.error).toBeNull();
    expect(hook.permissionDenied).toBe(false);
    expect(hook.noSpeechHeard).toBe(false);
  });

  it("reports supported:false with no SpeechRecognition on window (SSR/jsdom-safe)", async () => {
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    await mount();
    expect(hook.supported).toBe(false);
    let started: boolean | undefined;
    await act(async () => {
      started = await hook.start();
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
  });
});

describe("useSpeechRecognition — real permission denial", () => {
  it("surfaces 'not-allowed' as permissionDenied — a refusal is no longer a silent stop", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    expect(hook.listening).toBe(true);
    act(() => {
      instances[0].onerror?.({ error: "not-allowed" });
    });
    expect(hook.error).toBe("not-allowed");
    expect(hook.permissionDenied).toBe(true);
    expect(hook.listening).toBe(false);
  });

  it("surfaces 'service-not-allowed' as permissionDenied too", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "service-not-allowed" });
    });
    expect(hook.permissionDenied).toBe(true);
  });

  it("onend after onerror does NOT erase the reason", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "not-allowed" });
      instances[0].onend?.();
    });
    expect(hook.permissionDenied).toBe(true);
    expect(hook.listening).toBe(false);
  });

  it("a plain stop with no error leaves permissionDenied false — never a fabricated denial", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onend?.();
    });
    expect(hook.error).toBeNull();
    expect(hook.permissionDenied).toBe(false);
  });
});

describe("useSpeechRecognition — the other reasons stay distinct", () => {
  it("'no-speech' is its own state, never a denial", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "no-speech" });
    });
    expect(hook.error).toBe("no-speech");
    expect(hook.noSpeechHeard).toBe(true);
    expect(hook.permissionDenied).toBe(false);
  });

  it("an unrecognised code collapses to 'other' — we never invent a cause", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "some-future-code" });
    });
    expect(hook.error).toBe("other");
    expect(hook.permissionDenied).toBe(false);
    expect(hook.noSpeechHeard).toBe(false);
  });

  it("a missing error code collapses to 'other' rather than throwing", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onerror?.();
    });
    expect(hook.error).toBe("other");
  });
});

describe("useSpeechRecognition — start()", () => {
  it("keeps a real permission denial fail-closed instead of restarting capture", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "not-allowed" });
    });
    expect(hook.permissionDenied).toBe(true);
    let restarted: boolean | undefined;
    await act(async () => {
      restarted = await hook.start();
    });
    expect(restarted).toBe(false);
    expect(hook.error).toBe("not-allowed");
    expect(hook.permissionDenied).toBe(true);
    expect(instances).toHaveLength(1);
  });

  it("a synchronous start() throw stops the UI claiming to listen", async () => {
    startThrows = true;
    await mount();
    let started: boolean | undefined;
    await act(async () => {
      started = await hook.start();
    });
    expect(started).toBe(false);
    expect(hook.listening).toBe(false);
    expect(hook.error).toBe("other");
    expect(hook.permissionDenied).toBe(false);
  });

  it("still delivers transcripts", async () => {
    await mount();
    await act(async () => {
      await hook.start();
    });
    act(() => {
      instances[0].onresult?.({ results: [[{ transcript: "sun" }]] });
      hook.finish();
      instances[0].onend?.();
    });
    expect(transcripts).toEqual(["sun"]);
  });
});

describe("useSpeechRecognition — capture ownership", () => {
  it("fails closed when the server policy denies capture", async () => {
    policyAllowed = false;
    await mount("en-US", "turn-denied");
    let started: boolean | undefined;
    await act(async () => {
      started = await hook.start();
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
    expect(transcripts).toEqual([]);
  });

  it("ignores a prior turn's late events after a newer recording starts and finishes only its own transcript", async () => {
    await mount("fr-FR", "turn-A");
    await act(async () => {
      await hook.start();
    });
    const turnA = instances[0];
    const lateResult = turnA.onresult;
    const lateError = turnA.onerror;
    const lateEnd = turnA.onend;

    await renderProbe("fr-FR", "turn-B");
    await act(async () => {
      await hook.start();
      instances[1].onstart?.();
    });
    const turnB = instances[1];
    act(() => {
      lateResult?.({ results: [[{ transcript: "stale A" }]] });
      lateError?.({ error: "not-allowed" });
      lateEnd?.();
    });
    expect(hook.listening).toBe(true);
    expect(transcripts).toEqual([]);

    act(() => {
      turnB.onresult?.({ results: [[{ transcript: "current B" }]] });
      hook.finish();
      turnB.onend?.();
    });
    expect(transcripts).toEqual(["current B"]);
    expect(hook.listening).toBe(false);
  });

  it("uses the policy response language and discards a pending transcript after language changes", async () => {
    policyLanguage = "fr-CA";
    await mount("ja-JP", "turn-language");
    await act(async () => {
      await hook.start();
    });
    const firstRecording = instances[0];
    const lateResult = firstRecording.onresult;
    const lateEnd = firstRecording.onend;
    expect(firstRecording.lang).toBe("fr-CA");

    policyLanguage = "de-DE";
    await renderProbe("de-DE", "turn-language");
    act(() => {
      lateResult?.({ results: [[{ transcript: "stale language" }]] });
      lateEnd?.();
    });
    expect(transcripts).toEqual([]);
    await act(async () => {
      await hook.start();
    });
    expect(instances[1].lang).toBe("de-DE");
  });
});

describe("useSpeechRecognition — consent re-checked at start", () => {
  it("re-asks the server immediately before starting recognition", async () => {
    await mount("en-US", "turn-recheck");
    expect(fetch).toHaveBeenCalledTimes(1);
    let started: boolean | undefined;
    await act(async () => {
      started = await hook.start();
    });
    expect(started).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(vi.mocked(fetch).mock.calls[1]?.[0])).toContain("turnId=turn-recheck");
    expect(instances).toHaveLength(1);
  });

  it("never starts recognition after consent is withdrawn mid-lesson, even with an allowed cached policy", async () => {
    await mount("en-US", "turn-withdrawn");
    expect(hook.policy?.allowed).toBe(true);
    expect(hook.eligible).toBe(true);

    // A guardian withdraws consent; the hook's cached policy still says allowed.
    policyAllowed = false;
    let started: boolean | undefined;
    await act(async () => {
      started = await hook.start();
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
    expect(hook.listening).toBe(false);
    expect(hook.captureState).toBe("idle");
    expect(hook.policy?.allowed).toBe(false);
    expect(hook.eligible).toBe(false);

    // …and the mic stays closed on another tap.
    await act(async () => {
      started = await hook.start();
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
  });

  it("fails closed when the re-check cannot reach the server", async () => {
    await mount("en-US", "turn-offline");
    vi.mocked(fetch).mockImplementationOnce(async () => {
      throw new Error("offline");
    });
    let started: boolean | undefined;
    await act(async () => {
      started = await hook.start();
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
    expect(hook.captureState).toBe("failed");
    expect(hook.listening).toBe(false);
  });

  it("a cancel while the re-check is in flight keeps recognition from starting", async () => {
    await mount("en-US", "turn-cancel");
    let release: (() => void) | undefined;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              ok: true,
              json: async () => ({ allowed: true, responseLanguage: policyLanguage }),
            } as Response);
        }),
    );
    let pending: Promise<boolean> | undefined;
    act(() => {
      pending = hook.start();
    });
    expect(hook.captureState).toBe("requesting_permission");
    act(() => {
      hook.cancel();
    });
    let started: boolean | undefined;
    await act(async () => {
      release?.();
      started = await pending;
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
    expect(hook.captureState).toBe("cancelled");
  });
});

describe("useSpeechRecognition — consent re-check and context changes", () => {
  it("a context change while the re-check is in flight drops that start and leaves no stuck permission state", async () => {
    await renderHomeworkProbe(0);
    let release: (() => void) | undefined;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              ok: true,
              json: async () => ({ allowed: true, responseLanguage: policyLanguage }),
            } as Response);
        }),
    );
    let pending: Promise<boolean> | undefined;
    act(() => {
      pending = hook.start();
    });
    expect(hook.captureState).toBe("requesting_permission");
    await renderHomeworkProbe(1);
    expect(hook.captureState).toBe("cancelled");
    let started: boolean | undefined;
    await act(async () => {
      release?.();
      started = await pending;
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
    expect(hook.captureState).toBe("cancelled");
  });
});

describe("useSpeechRecognition — homework contexts", () => {
  it("does not request policy when capture is disabled", async () => {
    await renderHomeworkProbe(0, false);

    expect(fetch).not.toHaveBeenCalled();
    expect(hook.eligible).toBe(false);
  });

  it("requests the policy for the current homework problem", async () => {
    await renderHomeworkProbe(0);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toContain(
      "?context=homework&homeworkSessionId=homework-session-1&problemIndex=0",
    );
  });

  it("is eligible only when the policy allows capture and provides a response language", async () => {
    policyAllowed = false;
    await renderHomeworkProbe(0);
    expect(hook.eligible).toBe(false);

    policyAllowed = true;
    policyLanguage = null;
    await renderHomeworkProbe(1);
    expect(hook.eligible).toBe(false);

    policyLanguage = "en-US";
    await renderHomeworkProbe(2);
    expect(hook.eligible).toBe(true);
  });

  it("refetches on problem changes and cancels active recognition", async () => {
    await renderHomeworkProbe(0);
    await act(async () => {
      await hook.start();
    });
    expect(hook.listening).toBe(true);
    const activeRecognition = instances[0];

    await renderHomeworkProbe(1);

    // initial policy, the re-check made by start(), then the new problem's policy
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toContain(
      "problemIndex=0",
    );
    expect(String(vi.mocked(fetch).mock.calls[1]?.[0])).toContain(
      "problemIndex=0",
    );
    expect(String(vi.mocked(fetch).mock.calls[2]?.[0])).toContain(
      "problemIndex=1",
    );
    expect(abortedInstances).toContain(activeRecognition);
    expect(hook.captureState).toBe("cancelled");
    expect(hook.listening).toBe(false);
  });
});
