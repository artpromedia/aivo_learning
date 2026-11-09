import { describe, expect, it } from "vitest";
import { resolveExplainerFallback } from "../src/fallback.js";
import {
  applyExplainerLedgerEvent,
  explainerSettled,
  INITIAL_EXPLAINER_LEDGER,
} from "../src/state.js";
import { composeExplainerScript } from "../src/compose.js";
import { composeArgs } from "./fixtures.js";
import type { LessonExplainerDescriptor } from "../src/types.js";

const script = composeExplainerScript(composeArgs());

function descriptor(overrides: Partial<LessonExplainerDescriptor> = {}): LessonExplainerDescriptor {
  return {
    schemaVersion: "lesson-explainer/1",
    explainerId: "exp-1",
    status: "ready",
    lessonTemplateId: "tpl-1",
    lessonVersion: 1,
    contentHash: "sha256:abc",
    durationSec: Math.round(script.totalDurationMs / 1000),
    script,
    transcript: script.transcript,
    keyIdeas: script.keyIdeas,
    posterKind: "diagram",
    profileHash: "fp",
    canSkip: true,
    playback: { state: "not_started", progressMs: null, completedAt: null, skippedAt: null },
    source: "deterministic",
    ...overrides,
  };
}

describe("fallback ladder", () => {
  it("serves the storyboard when ready", () => {
    expect(resolveExplainerFallback(descriptor())).toEqual({ kind: "storyboard", cause: null });
  });

  it("keeps the storyboard (captions carry narration) when TTS is unavailable", () => {
    expect(resolveExplainerFallback(descriptor(), { ttsUnavailable: true })).toEqual({
      kind: "storyboard",
      cause: "tts_unavailable",
    });
  });

  it("audio-only is a learner choice, never silent", () => {
    expect(resolveExplainerFallback(descriptor(), { audioOnlyPreferred: true })).toEqual({
      kind: "audio_only",
      cause: "learner_choice",
    });
  });

  it("falls to transcript when the script is unavailable but a transcript exists", () => {
    const d = descriptor({ status: "failed_final", script: undefined });
    expect(resolveExplainerFallback(d)).toEqual({ kind: "transcript", cause: "failed" });
    expect(resolveExplainerFallback(d, { offline: true })).toEqual({ kind: "transcript", cause: "offline" });
  });

  it("falls to key ideas, then start_lesson — the lesson is ALWAYS startable", () => {
    const noTranscript = descriptor({ status: "failed_final", script: undefined, transcript: undefined });
    expect(resolveExplainerFallback(noTranscript).kind).toBe("key_ideas");
    const nothing = descriptor({
      status: "unavailable",
      script: undefined,
      transcript: undefined,
      keyIdeas: undefined,
    });
    expect(resolveExplainerFallback(nothing).kind).toBe("start_lesson");
  });

  it("policy-limited media serves the transcript reader without comment", () => {
    expect(resolveExplainerFallback(descriptor(), { transcriptOnlyPolicy: true })).toEqual({
      kind: "transcript",
      cause: "policy",
    });
  });

  it("retired assets never serve a storyboard", () => {
    const d = descriptor({ status: "retired", script: undefined, transcript: undefined, keyIdeas: undefined });
    expect(resolveExplainerFallback(d).kind).toBe("start_lesson");
  });
});

describe("playback ledger", () => {
  const at = "2026-08-08T12:00:00.000Z";

  it("moves not_started → in_progress → completed", () => {
    let ledger = INITIAL_EXPLAINER_LEDGER;
    ledger = applyExplainerLedgerEvent(ledger, { type: "played", positionMs: 0, at });
    expect(ledger.state).toBe("in_progress");
    ledger = applyExplainerLedgerEvent(ledger, { type: "completed", at });
    expect(ledger.state).toBe("completed");
    expect(ledger.completedAt).toBe(at);
    expect(explainerSettled(ledger)).toBe(true);
  });

  it("skip settles the ledger; completion outranks a later skip", () => {
    let ledger = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "skipped", at });
    expect(ledger.state).toBe("skipped");
    let done = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "completed", at });
    done = applyExplainerLedgerEvent(done, { type: "skipped", at: "2026-08-08T12:01:00.000Z" });
    expect(done.state).toBe("completed");
  });

  it("replay/progress after settling never regresses the state", () => {
    let ledger = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "completed", at });
    ledger = applyExplainerLedgerEvent(ledger, { type: "played", positionMs: 5000, at });
    expect(ledger.state).toBe("completed");
    expect(ledger.progressMs).toBe(5000);
    ledger = applyExplainerLedgerEvent(ledger, { type: "replayed", at });
    expect(ledger.state).toBe("completed");
  });

  it("duplicate completion keeps the first timestamp (idempotent)", () => {
    let ledger = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "completed", at });
    ledger = applyExplainerLedgerEvent(ledger, { type: "completed", at: "2026-08-08T13:00:00.000Z" });
    expect(ledger.completedAt).toBe(at);
  });
});
