import { describe, expect, it, vi } from "vitest";
import type { AudioGuidance, CapturePolicy, StageIdentity } from "@aivo/tutor-surface-protocol";
import { LEARNER_STAGE_PARITY_SNAPSHOT as snapshot } from "@aivo/tutor-surface-protocol";
import { AUDIO_START_TIMEOUT_MS, AUDIO_WAITING_MS, authoredCueAt, claimAudioScope, createStageAudio, graphemeSpan, mayAutoPlay, mayPlayCosmeticCue, resolveAudioLocale, segmentInstruction, stageAudioGuidance, wordSpanAt } from "../learner/audio.js";
import { createStageCapture, resolveCapturePolicy } from "../learner/speech.js";
import type { CaptureSignal, MediaPort, PlaybackSignal, StageClock } from "../learner/ports.js";

const stage: StageIdentity = { sessionId: "s-1", problemId: "p-1", revision: 3 };
const next: StageIdentity = { sessionId: "s-1", problemId: "p-2", revision: 3 };
const digest = "b".repeat(64);
function fakeClock() {
  let now = 0; let seq = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const clock: StageClock = { now: () => now, random: () => 0.5, setTimeout: (run, delay) => { const id = ++seq; timers.set(id, { at: now + delay, run }); return id; }, clearTimeout: (id) => { timers.delete(id as number); } };
  const advance = (ms: number) => { now += ms; for (const [id, timer] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (timer.at <= now) { timers.delete(id); timer.run(); } };
  return { clock, advance, pending: () => timers.size };
}
function fakePort(overrides: Partial<ReturnType<MediaPort["capabilities"]>> = {}) {
  const listeners = new Set<(signal: PlaybackSignal | CaptureSignal) => void>();
  const plays: string[] = []; const stops: string[] = []; const begins: string[] = []; const cancels: string[] = []; const submissions: Array<{ captureId: string; commandId?: string }> = [];
  const port: MediaPort = {
    capabilities: () => ({ playback: true, boundaries: true, authoredMedia: true, capture: true, voices: null, ...overrides }),
    play: (_segment, id) => { plays.push(id); },
    stop: (id) => { stops.push(id); },
    beginCapture: async (_stage, id) => { begins.push(id); },
    stopCapture: async (id, submission) => { submissions.push({ captureId: id, commandId: submission?.commandId }); },
    cancelCapture: (id) => { cancels.push(id); },
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
  };
  return { port, plays, stops, begins, cancels, submissions, emit: (signal: PlaybackSignal | CaptureSignal) => listeners.forEach((listener) => listener(signal)), listeners };
}
const guidance = (text = "Tap the red apple", availability: AudioGuidance["availability"] = "manual", locale = "en"): AudioGuidance => ({ cueId: "cue-1", segment: { id: "cue-1", locale, text, captionText: text, source: "tts" }, availability, a11yLabel: `Listen: ${text}` });

describe("stage audio owner", () => {
  it("20 rapid replay taps leave exactly one live generation and ignore every stale callback", () => {
    const { clock } = fakeClock(); const media = fakePort();
    const audio = createStageAudio({ port: media.port, clock });
    for (let i = 0; i < 20; i += 1) audio.play(stage, guidance(), { explicit: true });
    expect(media.plays).toHaveLength(20);
    expect(new Set(media.plays).size).toBe(20);
    expect(media.stops).toEqual(media.plays.slice(0, 19));
    media.plays.slice(0, 19).forEach((playbackId) => media.emit({ type: "AUDIO_STARTED", playbackId }));
    expect(audio.getSnapshot().status).toBe("starting");
    media.emit({ type: "AUDIO_STARTED", playbackId: media.plays[19] });
    expect(audio.getSnapshot()).toMatchObject({ status: "playing", playbackId: media.plays[19], emphasis: "segment" });
    media.emit({ type: "AUDIO_ENDED", playbackId: media.plays[3] });
    expect(audio.getSnapshot().status).toBe("playing");
  });
  it("orders events: cues before start and after end are ignored; boundaries snap to grapheme-safe word spans", () => {
    const { clock } = fakeClock(); const media = fakePort();
    const audio = createStageAudio({ port: media.port, clock });
    audio.play(stage, guidance(), { explicit: true });
    const id = media.plays[0];
    media.emit({ type: "AUDIO_CUE", playbackId: id, charStart: 4 });
    expect(audio.getSnapshot().span).toBeNull();
    media.emit({ type: "AUDIO_STARTED", playbackId: id });
    media.emit({ type: "AUDIO_CUE", playbackId: id, charStart: 4 });
    expect(audio.getSnapshot()).toMatchObject({ emphasis: "word", span: { start: 4, end: 7 } });
    media.emit({ type: "AUDIO_CUE", playbackId: id, charStart: 400, charEnd: 410 });
    expect(audio.getSnapshot().span).toEqual({ start: 4, end: 7 });
    media.emit({ type: "AUDIO_ENDED", playbackId: id });
    media.emit({ type: "AUDIO_CUE", playbackId: id, charStart: 8 });
    expect(audio.getSnapshot()).toMatchObject({ status: "idle", span: null, announcement: { kind: "ended" } });
  });
  it("shows a quiet waiting state after 500 ms and cancels that generation after 1500 ms, keeping replay", () => {
    const { clock, advance } = fakeClock(); const media = fakePort();
    const audio = createStageAudio({ port: media.port, clock });
    audio.play(stage, guidance(), { explicit: true });
    advance(AUDIO_WAITING_MS);
    expect(audio.getSnapshot().status).toBe("waiting");
    advance(AUDIO_START_TIMEOUT_MS - AUDIO_WAITING_MS);
    expect(audio.getSnapshot()).toMatchObject({ status: "idle", playbackId: null, announcement: { kind: "start-timeout" } });
    expect(media.stops).toEqual([media.plays[0]]);
    media.emit({ type: "AUDIO_STARTED", playbackId: media.plays[0] });
    expect(audio.getSnapshot().status).toBe("idle");
    expect(audio.play(stage, guidance(), { explicit: true })).toBe(true);
  });
  it("never plays restricted guidance, and reports unsupported engines honestly", () => {
    const { clock } = fakeClock(); const media = fakePort({ playback: false });
    const audio = createStageAudio({ port: media.port, clock });
    expect(audio.play(stage, guidance("secret", "restricted"), { explicit: true })).toBe(false);
    expect(audio.getSnapshot()).toMatchObject({ status: "restricted" });
    expect(audio.play(stage, guidance(), { explicit: true })).toBe(false);
    expect(audio.getSnapshot()).toMatchObject({ status: "unavailable", announcement: { kind: "unavailable" } });
    expect(media.plays).toHaveLength(0);
  });
  it("suppresses automatic read-aloud for quiet, assistive, background and active narration; explicit replay stays", () => {
    const auto = guidance("Hi", "profile-auto");
    expect(mayAutoPlay(auto, {})).toBe(true);
    for (const ctx of [{ quiet: true }, { assistive: true }, { background: true }, { activeNarration: true }]) expect(mayAutoPlay(auto, ctx)).toBe(false);
    expect(mayAutoPlay(guidance("Hi", "manual"), {})).toBe(false);
    const { clock } = fakeClock(); const media = fakePort();
    const audio = createStageAudio({ port: media.port, clock });
    expect(audio.play(stage, auto, { explicit: false, assistive: true })).toBe(false);
    expect(audio.play(stage, auto, { explicit: true, assistive: true })).toBe(true);
    expect(mayPlayCosmeticCue({ status: "playing" }, { quiet: false, soundEnabled: true })).toBe(false);
    expect(mayPlayCosmeticCue({ status: "idle" }, { quiet: true, soundEnabled: true })).toBe(false);
    expect(mayPlayCosmeticCue({ status: "idle" }, { quiet: false, soundEnabled: true })).toBe(true);
  });
  it("cleans up on problem switch and sign-out; preempts other scopes only when claiming", () => {
    const { clock, pending } = fakeClock(); const media = fakePort();
    const calm = vi.fn();
    const releaseCalm = claimAudioScope({ id: "calm-audio", stop: calm });
    const audio = createStageAudio({ port: media.port, clock });
    expect(calm).not.toHaveBeenCalled();
    audio.play(stage, guidance(), { explicit: true });
    expect(calm).toHaveBeenCalledTimes(1);
    audio.reset(next);
    expect(audio.getSnapshot()).toMatchObject({ status: "idle", stage: next, playbackId: null });
    expect(pending()).toBe(0);
    media.emit({ type: "AUDIO_STARTED", playbackId: media.plays[0] });
    expect(audio.getSnapshot().status).toBe("idle");
    audio.play(next, guidance(), { explicit: true });
    audio.dispose();
    expect(media.listeners.size).toBe(0);
    expect(media.stops).toContain(media.plays[1]);
    releaseCalm();
  });
  it("is interrupted by another scope claiming the stage and rehydrates as paused", () => {
    const { clock } = fakeClock(); const media = fakePort();
    const audio = createStageAudio({ port: media.port, clock });
    audio.play(stage, guidance(), { explicit: true });
    media.emit({ type: "AUDIO_STARTED", playbackId: media.plays[0] });
    const release = claimAudioScope({ id: "speech-discovery", stop: () => undefined });
    expect(audio.getSnapshot()).toMatchObject({ status: "paused", announcement: { kind: "paused" } });
    release(); audio.dispose();
  });
  it("one announcement per semantic transition, not per word", () => {
    const { clock } = fakeClock(); const media = fakePort();
    const audio = createStageAudio({ port: media.port, clock });
    const seen = new Set<string>();
    audio.subscribe(() => { const a = audio.getSnapshot().announcement; if (a) seen.add(`${a.id}:${a.kind}`); });
    audio.play(stage, guidance(), { explicit: true });
    const id = media.plays[0];
    media.emit({ type: "AUDIO_STARTED", playbackId: id });
    for (const charStart of [0, 4, 8, 12]) media.emit({ type: "AUDIO_CUE", playbackId: id, charStart });
    media.emit({ type: "AUDIO_ENDED", playbackId: id });
    expect([...seen].map((value) => value.split(":").pop())).toEqual(["playing", "ended"]);
  });
});

describe("text spans and language", () => {
  it("snaps UTF-16 ranges to grapheme clusters (emoji, ZWJ, combining marks)", () => {
    const family = "Hi 👨‍👩‍👧 there";
    expect(graphemeSpan(family, 3, 4)).toEqual({ start: 3, end: 11 });
    expect(graphemeSpan("cafe\u0301 au lait", 3, 4)).toEqual({ start: 3, end: 5 });
    expect(graphemeSpan("abc", 2, 9)).toBeNull();
    expect(graphemeSpan("abc", 2, 2)).toBeNull();
  });
  it("finds words in right-to-left and multiword locales", () => {
    const arabic = "اضغط على التفاحة الحمراء";
    const span = wordSpanAt(arabic, 9, "ar")!;
    expect(arabic.slice(span.start, span.end)).toBe("التفاحة");
    const japanese = "赤いりんごをタップしてね";
    const ja = wordSpanAt(japanese, 0, "ja");
    expect(ja && ja.end > ja.start).toBe(true);
  });
  it("segments long translated instructions into short units at sentence/word boundaries", () => {
    const out = segmentInstruction("Look at the picture. Now find every red apple that is sitting on the table next to the green basket and tap each one.", "en", 40);
    expect(out[0]).toBe("Look at the picture.");
    expect(out.every((line) => line.length <= 40)).toBe(true);
    expect(out.join(" ").replace(/\s+/g, " ")).toContain("tap each one.");
  });
  it("validates requested/served locales with explicit fallback", () => {
    expect(resolveAudioLocale("es-MX", ["es-ES", "en-US"])).toEqual({ locale: "es-ES", fallback: true });
    expect(resolveAudioLocale("en-US", ["en-US"])).toEqual({ locale: "en-US", fallback: false });
    expect(resolveAudioLocale("ar", ["en-US"])).toBeNull();
    expect(resolveAudioLocale("../x", null)).toBeNull();
  });
  it("builds guidance from the snapshot with the read-aloud guard and authored windows", () => {
    const restricted = stageAudioGuidance(snapshot, { permitted: false, autoRead: true, label: (text) => `Listen: ${text}` });
    expect(restricted.every((item) => item.availability === "restricted")).toBe(true);
    const withAsset = { ...snapshot, narration: { cueRevision: 1, cues: snapshot.prompt, asset: { assetId: "narr_1", format: "audio/mpeg" as const, path: "/api/lesson-shell/assets/narr_1", durationMs: 4000, windows: [{ cueId: snapshot.prompt[0].id, startMs: 0, endMs: 2000 }] } } };
    const authored = stageAudioGuidance(withAsset, { permitted: true, autoRead: false, label: (text) => text });
    expect(authored[0].segment).toMatchObject({ source: "authored-media", mediaAssetId: "narr_1" });
    expect(authored[0].availability).toBe("manual");
    expect(authoredCueAt(withAsset.narration, 1500)).toBe(snapshot.prompt[0].id);
    expect(authoredCueAt(withAsset.narration, Number.NaN)).toBeNull();
  });
});

describe("stage speech capture", () => {
  const enabled: CapturePolicy = { kind: "enabled", purpose: "assessed-speech", locale: "es-ES", policyVersion: "policy-1" };
  const speechWorkspace = { kind: "speech" as const, surfaceId: "say", audioPolicy: "permitted" as const };
  it("resolves capture policy fail-closed", () => {
    const base = { organizationEnabled: true, consented: true, online: true, engineSupported: true, workspace: speechWorkspace, servedLocale: "es-ES", serviceLocales: ["es-ES"], purpose: "assessed-speech" as const, policyVersion: "policy-1" };
    expect(resolveCapturePolicy(base)).toEqual(enabled);
    expect(resolveCapturePolicy({ ...base, consented: false })).toEqual({ kind: "disabled", reason: "no-consent" });
    expect(resolveCapturePolicy({ ...base, online: false })).toEqual({ kind: "disabled", reason: "offline" });
    expect(resolveCapturePolicy({ ...base, engineSupported: false })).toEqual({ kind: "disabled", reason: "unsupported" });
    expect(resolveCapturePolicy({ ...base, serviceLocales: ["en-US"] })).toEqual({ kind: "disabled", reason: "unsupported" });
    expect(resolveCapturePolicy({ ...base, policyVersion: null })).toEqual({ kind: "disabled", reason: "policy-unavailable" });
    expect(resolveCapturePolicy({ ...base, workspace: { ...speechWorkspace, audioPolicy: "alternative-required" } })).toEqual({ kind: "disabled", reason: "construct" });
    expect(resolveCapturePolicy({ ...base, workspace: { kind: "instruction", surfaceId: "x" } })).toEqual({ kind: "disabled", reason: "construct" });
  });
  it("records only on explicit Record, stops at the 20 s limit, and issues one receipt for one explicit attempt", async () => {
    const { clock, advance } = fakeClock(); const media = fakePort();
    const ids = ["cmd-1", "cmd-2"];
    const capture = createStageCapture({ port: media.port, clock, newCommandId: () => ids.shift()! });
    expect(media.begins).toHaveLength(0);
    await capture.record(stage, enabled);
    const captureId = media.begins[0];
    expect(capture.getSnapshot().status).toBe("requesting-permission");
    media.emit({ type: "CAPTURE_STATE", stage, captureId, state: "recording" });
    advance(20_000);
    await Promise.resolve();
    expect(media.submissions).toEqual([{ captureId, commandId: "cmd-1" }]);
    media.emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: "cmd-1", receipt: { version: "speech-attempt-receipt@v1", attemptId: "att-1", digest }, transcript: "hola" });
    expect(capture.getSnapshot()).toMatchObject({ status: "review", transcript: "hola" });
    media.emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: "cmd-1", receipt: { version: "speech-attempt-receipt@v1", attemptId: "att-2", digest }, transcript: "x" });
    expect(capture.getSnapshot().receipt?.attemptId).toBe("att-1");
    expect(capture.takeEvidence("say")).toEqual({ commandId: "cmd-1", evidence: { kind: "voice-ref", surfaceId: "say", attemptId: "att-1", digest } });
    expect(capture.takeEvidence("say")).toBeNull();
    capture.release("cmd-1");
    expect(capture.takeEvidence("say")?.commandId).toBe("cmd-1");
  });
  it("rejects stale, cross-revision, wrong-key and wrong-version receipts", async () => {
    const { clock } = fakeClock(); const media = fakePort();
    const capture = createStageCapture({ port: media.port, clock, newCommandId: () => "cmd-9" });
    await capture.record(stage, enabled);
    const captureId = media.begins[0];
    media.emit({ type: "CAPTURE_STATE", stage, captureId, state: "recording" });
    await capture.stop();
    const receipt = { version: "speech-attempt-receipt@v1" as const, attemptId: "att-1", digest };
    media.emit({ type: "SPEECH_RECEIPT_READY", stage: { ...stage, revision: 4 }, captureId, commandId: "cmd-9", receipt });
    media.emit({ type: "SPEECH_RECEIPT_READY", stage, captureId: "old", commandId: "cmd-9", receipt });
    media.emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: "cmd-other", receipt });
    media.emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: "cmd-9", receipt: { ...receipt, version: "speech-attempt-receipt@v0" as never } });
    expect(capture.getSnapshot()).toMatchObject({ status: "processing", receipt: null });
    capture.reset(next);
    media.emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: "cmd-9", receipt });
    expect(capture.getSnapshot()).toMatchObject({ status: "idle", stage: next, receipt: null });
    expect(media.cancels).toEqual([captureId]);
  });
  it("presents honest unavailable states (denied, no consent, revoked) and never yields evidence", async () => {
    const { clock } = fakeClock(); const media = fakePort();
    const capture = createStageCapture({ port: media.port, clock, newCommandId: () => "cmd" });
    await capture.record(stage, { kind: "disabled", reason: "no-consent" });
    expect(capture.getSnapshot()).toMatchObject({ status: "unavailable", reason: "no-consent" });
    expect(media.begins).toHaveLength(0);
    await capture.record(stage, enabled);
    media.emit({ type: "CAPTURE_STATE", stage, captureId: media.begins[0], state: "unavailable", reason: "permission-denied" });
    expect(capture.getSnapshot()).toMatchObject({ status: "unavailable", reason: "permission-denied" });
    await capture.record(stage, enabled);
    media.emit({ type: "CAPTURE_STATE", stage, captureId: media.begins[1], state: "recording" });
    capture.revoke("revoked");
    expect(capture.getSnapshot()).toMatchObject({ status: "unavailable", reason: "revoked" });
    capture.restore("offline");
    expect(capture.getSnapshot()).toMatchObject({ status: "unavailable", reason: "revoked" });
    capture.revoke("offline");
    capture.restore("offline");
    expect(capture.getSnapshot()).toMatchObject({ status: "idle", reason: null });
    expect(capture.takeEvidence("say")).toBeNull();
    expect(media.cancels).toContain(media.begins[1]);
  });
  it("dictation produces only an editable text equivalent, never acoustic evidence", async () => {
    const { clock } = fakeClock(); const media = fakePort();
    const capture = createStageCapture({ port: media.port, clock, newCommandId: () => "cmd-d" });
    await capture.record(stage, { kind: "enabled", purpose: "dictation", locale: "en", policyVersion: "p" });
    const captureId = media.begins[0];
    media.emit({ type: "CAPTURE_STATE", stage, captureId, state: "recording" });
    await capture.stop();
    media.emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: "cmd-d", receipt: { version: "speech-attempt-receipt@v1", attemptId: "a", digest }, transcript: "seven" });
    expect(capture.getSnapshot().transcript).toBe("seven");
    expect(capture.takeEvidence("say")).toBeNull();
  });
  it("cancel disposes the recording and offers re-record", async () => {
    const { clock } = fakeClock(); const media = fakePort();
    const capture = createStageCapture({ port: media.port, clock, newCommandId: () => "cmd" });
    await capture.record(stage, enabled);
    media.emit({ type: "CAPTURE_STATE", stage, captureId: media.begins[0], state: "recording" });
    capture.cancel();
    expect(capture.getSnapshot()).toMatchObject({ status: "cancelled", receipt: null, commandId: null });
    await capture.record(stage, enabled);
    expect(media.begins).toHaveLength(2);
    capture.dispose();
    expect(media.listeners.size).toBe(0);
  });
});
