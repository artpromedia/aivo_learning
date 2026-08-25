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
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e?: { error?: unknown }) => void) | null;
}

let instances: FakeRecognition[] = [];
let startThrows = false;

function installFakeRecognition() {
  class Fake implements FakeRecognition {
    lang = "";
    interimResults = false;
    continuous = false;
    onresult: FakeRecognition["onresult"] = null;
    onend: FakeRecognition["onend"] = null;
    onerror: FakeRecognition["onerror"] = null;
    start() {
      if (startThrows) throw new Error("InvalidStateError");
    }
    stop() {}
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

function Probe({ lang }: { lang?: string }) {
  hook = useSpeechRecognition((text) => transcripts.push(text), lang);
  return null;
}

function mount(lang?: string) {
  act(() => {
    root.render(<Probe lang={lang} />);
  });
}

beforeEach(() => {
  instances = [];
  transcripts = [];
  startThrows = false;
  installFakeRecognition();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  vi.clearAllMocks();
});

describe("useSpeechRecognition — return shape", () => {
  it("keeps the original fields (start/stop/listening/supported) — additive change only", () => {
    mount();
    expect(typeof hook.start).toBe("function");
    expect(typeof hook.stop).toBe("function");
    expect(hook.listening).toBe(false);
    expect(hook.supported).toBe(true);
    // …and adds the reason channel, quiet until something actually happens.
    expect(hook.error).toBeNull();
    expect(hook.permissionDenied).toBe(false);
    expect(hook.noSpeechHeard).toBe(false);
  });

  it("reports supported:false with no SpeechRecognition on window (SSR/jsdom-safe)", () => {
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    mount();
    expect(hook.supported).toBe(false);
    let started: boolean | undefined;
    act(() => {
      started = hook.start();
    });
    expect(started).toBe(false);
    expect(instances).toHaveLength(0);
  });
});

describe("useSpeechRecognition — real permission denial", () => {
  it("surfaces 'not-allowed' as permissionDenied — a refusal is no longer a silent stop", () => {
    mount();
    act(() => {
      hook.start();
    });
    expect(hook.listening).toBe(true);
    act(() => {
      instances[0].onerror?.({ error: "not-allowed" });
    });
    expect(hook.error).toBe("not-allowed");
    expect(hook.permissionDenied).toBe(true);
    expect(hook.listening).toBe(false);
  });

  it("surfaces 'service-not-allowed' as permissionDenied too", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "service-not-allowed" });
    });
    expect(hook.permissionDenied).toBe(true);
  });

  it("onend after onerror does NOT erase the reason", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "not-allowed" });
      instances[0].onend?.();
    });
    expect(hook.permissionDenied).toBe(true);
    expect(hook.listening).toBe(false);
  });

  it("a plain stop with no error leaves permissionDenied false — never a fabricated denial", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onend?.();
    });
    expect(hook.error).toBeNull();
    expect(hook.permissionDenied).toBe(false);
  });
});

describe("useSpeechRecognition — the other reasons stay distinct", () => {
  it("'no-speech' is its own state, never a denial", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "no-speech" });
    });
    expect(hook.error).toBe("no-speech");
    expect(hook.noSpeechHeard).toBe(true);
    expect(hook.permissionDenied).toBe(false);
  });

  it("an unrecognised code collapses to 'other' — we never invent a cause", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "some-future-code" });
    });
    expect(hook.error).toBe("other");
    expect(hook.permissionDenied).toBe(false);
    expect(hook.noSpeechHeard).toBe(false);
  });

  it("a missing error code collapses to 'other' rather than throwing", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onerror?.();
    });
    expect(hook.error).toBe("other");
  });
});

describe("useSpeechRecognition — start()", () => {
  it("clears a previous reason so a granted permission is not shadowed by a stale denial", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onerror?.({ error: "not-allowed" });
    });
    expect(hook.permissionDenied).toBe(true);
    act(() => {
      hook.start();
    });
    expect(hook.error).toBeNull();
    expect(hook.permissionDenied).toBe(false);
    expect(hook.listening).toBe(true);
  });

  it("a synchronous start() throw stops the UI claiming to listen", () => {
    startThrows = true;
    mount();
    let started: boolean | undefined;
    act(() => {
      started = hook.start();
    });
    expect(started).toBe(false);
    expect(hook.listening).toBe(false);
    expect(hook.error).toBe("other");
    expect(hook.permissionDenied).toBe(false);
  });

  it("still delivers transcripts", () => {
    mount();
    act(() => {
      hook.start();
    });
    act(() => {
      instances[0].onresult?.({ results: [[{ transcript: "sun" }]] });
    });
    expect(transcripts).toEqual(["sun"]);
  });
});
