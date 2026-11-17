import { cueAt, type GlobalCaptionCue } from "@aivo/lesson-media";
import { AudioGuidanceSchema, AudioSegmentSchema, type AudioGuidance, type AudioSegment, type LearnerSnapshotV1, type StageIdentity } from "@aivo/tutor-surface-protocol";
import type { MediaEvent, MediaPort, PlaybackSignal, StageClock } from "./ports.js";

export const AUDIO_WAITING_MS = 500;
export const AUDIO_START_TIMEOUT_MS = 1500;
export const INSTRUCTION_SEGMENT_CHARS = 90;

export type AudioStatus = "idle" | "starting" | "waiting" | "playing" | "paused" | "unavailable" | "restricted";
export type AudioAnnouncement = "playing" | "ended" | "paused" | "unavailable" | "start-timeout" | "restricted";
export interface TextSpan { start: number; end: number }
export interface StageAudioState {
  status: AudioStatus;
  stage: StageIdentity | null;
  cueId: string | null;
  playbackId: string | null;
  text: string | null;
  locale: string | null;
  span: TextSpan | null;
  emphasis: "word" | "segment" | null;
  announcement: { id: string; kind: AudioAnnouncement } | null;
  startLatencyMs: number | null;
}
export interface AudioPlayContext { explicit: boolean; quiet?: boolean; assistive?: boolean; background?: boolean }

const IDLE: StageAudioState = { status: "idle", stage: null, cueId: null, playbackId: null, text: null, locale: null, span: null, emphasis: null, announcement: null, startLatencyMs: null };

export function parseAudioSegment(value: unknown): AudioSegment | null {
  const parsed = AudioSegmentSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
export function parseAudioGuidance(value: unknown): AudioGuidance | null {
  const parsed = AudioGuidanceSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

type Segmenter = { segment(input: string): Iterable<{ segment: string; index: number; isWordLike?: boolean }> };
function segmenter(locale: string, granularity: "grapheme" | "word" | "sentence"): Segmenter | null {
  const ctor = (Intl as unknown as { Segmenter?: new (locale: string, options: { granularity: string }) => Segmenter }).Segmenter;
  try { return ctor ? new ctor(locale, { granularity }) : null; } catch { return null; }
}
const COMBINING = /[\u0300-\u036f\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0900-\u0903\u093a-\u094f\u0951-\u0957\u0962\u0963\u200c\u200d\ufe00-\ufe0f]/;
function graphemeBoundaries(text: string, locale: string): number[] {
  const seg = segmenter(locale, "grapheme");
  if (seg) return [...[...seg.segment(text)].map((part) => part.index), text.length];
  const out = [0];
  for (let i = 0; i < text.length;) {
    const code = text.charCodeAt(i);
    i += code >= 0xd800 && code <= 0xdbff && i + 1 < text.length ? 2 : 1;
    while (i < text.length && (COMBINING.test(text[i]) || text.charCodeAt(i) === 0x200d || (text.charCodeAt(i) >= 0xdc00 && text.charCodeAt(i) <= 0xdfff))) {
      i += text.charCodeAt(i) === 0x200d && i + 1 < text.length ? (text.charCodeAt(i + 1) >= 0xd800 && text.charCodeAt(i + 1) <= 0xdbff ? 3 : 2) : 1;
    }
    out.push(Math.min(i, text.length));
  }
  return out;
}
/** Snap an engine-reported UTF-16 range outward to whole grapheme clusters; null when the range is not inside the text. */
export function graphemeSpan(text: string, charStart: number, charEnd: number, locale = "und"): TextSpan | null {
  if (!Number.isInteger(charStart) || !Number.isInteger(charEnd) || charStart < 0 || charEnd <= charStart || charEnd > text.length) return null;
  const bounds = graphemeBoundaries(text, locale);
  let start = 0;
  let end = text.length;
  for (const b of bounds) { if (b <= charStart) start = b; if (b >= charEnd) { end = b; break; } }
  return end > start ? { start, end } : null;
}
/** The word containing `charIndex` (engines that report only a boundary start, or a zero length). */
export function wordSpanAt(text: string, charIndex: number, locale: string): TextSpan | null {
  if (!Number.isInteger(charIndex) || charIndex < 0 || charIndex >= text.length) return null;
  const seg = segmenter(locale, "word");
  if (seg) {
    for (const part of seg.segment(text)) if (charIndex >= part.index && charIndex < part.index + part.segment.length) return part.isWordLike === false ? null : graphemeSpan(text, part.index, part.index + part.segment.length, locale);
    return null;
  }
  let start = charIndex;
  let end = charIndex;
  while (start > 0 && !/\s/.test(text[start - 1])) start -= 1;
  while (end < text.length && !/\s/.test(text[end])) end += 1;
  return graphemeSpan(text, start, end, locale);
}
/** Split one instruction into short spoken/captioned units: sentences, then word boundaries under `maxChars`. */
export function segmentInstruction(text: string, locale: string, maxChars = INSTRUCTION_SEGMENT_CHARS): string[] {
  const sentences = segmenter(locale, "sentence");
  const parts = sentences ? [...sentences.segment(text)].map((part) => part.segment) : text.split(/(?<=[.!?。！？؟])\s*/u);
  const out: string[] = [];
  for (const raw of parts.map((part) => part.trim()).filter(Boolean)) {
    if (raw.length <= maxChars) { out.push(raw); continue; }
    const words = segmenter(locale, "word");
    const pieces = words ? [...words.segment(raw)].map((part) => part.segment) : raw.split(/(\s+)/);
    let line = "";
    for (const piece of pieces) {
      if ((line + piece).trim().length > maxChars && line.trim()) { out.push(line.trim()); line = ""; }
      line += piece;
    }
    if (line.trim()) out.push(line.trim());
  }
  return out;
}
/** Exact locale, else same base language (explicitly flagged so the UI can present the served language). */
export function resolveAudioLocale(requested: string, available: readonly string[] | null): { locale: string; fallback: boolean } | null {
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(requested)) return null;
  if (!available) return { locale: requested, fallback: false };
  const lower = requested.toLowerCase();
  const exact = available.find((value) => value.toLowerCase() === lower);
  if (exact) return { locale: exact, fallback: false };
  const base = lower.split("-")[0];
  const near = available.find((value) => value.toLowerCase() === base) ?? available.find((value) => value.toLowerCase().split("-")[0] === base);
  return near ? { locale: near, fallback: near.toLowerCase() !== base } : null;
}

/**
 * Snapshot prompt cues → one guidance per cue. Read-aloud restriction (`readAloudPermitted`) applies to
 * built-in, authored, auto, replay and companion entries alike; restricted guidance never reaches a port.
 */
export function stageAudioGuidance(snapshot: Pick<LearnerSnapshotV1, "prompt" | "narration">, options: { permitted: boolean; autoRead: boolean; label: (text: string) => string }): AudioGuidance[] {
  const windows = new Set(snapshot.narration?.asset?.windows.map((window) => window.cueId));
  const cues = snapshot.narration?.cues ?? snapshot.prompt;
  return cues.flatMap((cue) => {
    const segment = snapshot.narration?.asset && windows.has(cue.id)
      ? { id: cue.id, locale: cue.lang, text: cue.text, captionText: cue.text, source: "authored-media" as const, mediaAssetId: snapshot.narration.asset.assetId }
      : { id: cue.id, locale: cue.lang, text: cue.text, captionText: cue.text, source: "tts" as const };
    const guidance = parseAudioGuidance({ cueId: cue.id, segment, availability: options.permitted ? options.autoRead ? "profile-auto" : "manual" : "restricted", a11yLabel: options.label(cue.text).slice(0, 300) });
    return guidance ? [guidance] : [];
  });
}
/** Reuses the lesson-media caption cue model to map reported player time to the authored cue. */
export function authoredCueAt(narration: LearnerSnapshotV1["narration"], mediaMs: number): string | null {
  const asset = narration?.asset;
  if (!asset || !Number.isFinite(mediaMs)) return null;
  const cues: GlobalCaptionCue[] = asset.windows.map((window, index) => ({ startMs: window.startMs, endMs: window.endMs, text: window.cueId, sceneId: window.cueId, sceneIndex: index, sceneLabel: "" }));
  return cueAt(cues, mediaMs)?.sceneId ?? null;
}
export function mayAutoPlay(guidance: AudioGuidance, context: Omit<AudioPlayContext, "explicit"> & { activeNarration?: boolean }): boolean {
  return guidance.availability === "profile-auto" && !context.quiet && !context.assistive && !context.background && !context.activeNarration;
}
/** One optional `soft-confirm` cue for a settled result; silent during speech and in quiet/muted profiles. */
export function mayPlayCosmeticCue(state: Pick<StageAudioState, "status">, preferences: { quiet: boolean; soundEnabled: boolean }): boolean {
  return preferences.soundEnabled && !preferences.quiet && !["starting", "waiting", "playing"].includes(state.status);
}

export interface AudioScope { readonly id: string; stop(): void }
const scopes = new Map<string, AudioScope>();
/** One audio source owns the stage: claiming a scope stops every other registered scope (calm audio, probes, legacy speak). */
export function claimAudioScope(scope: AudioScope): () => void {
  for (const [id, other] of scopes) if (id !== scope.id) { try { other.stop(); } catch { /* a failing scope never blocks the stage */ } }
  scopes.set(scope.id, scope);
  return () => { if (scopes.get(scope.id) === scope) scopes.delete(scope.id); };
}
export function registerAudioScope(scope: AudioScope): () => void {
  scopes.set(scope.id, scope);
  return () => { if (scopes.get(scope.id) === scope) scopes.delete(scope.id); };
}

function sameStage(a: StageIdentity | null, b: StageIdentity | null): boolean {
  return !!a && !!b && a.sessionId === b.sessionId && a.problemId === b.problemId && a.revision === b.revision;
}
export interface StageAudioController {
  getSnapshot(): StageAudioState;
  subscribe(listener: () => void): () => void;
  play(stage: StageIdentity, guidance: AudioGuidance, context: AudioPlayContext, window?: { startMs: number; endMs: number }): boolean;
  stop(): void;
  background(): void;
  reset(stage: StageIdentity | null): void;
  dispose(): void;
}
export function createStageAudio({ port, clock, scopeId = "learner-stage", onEvent }: { port: MediaPort; clock: StageClock; scopeId?: string; onEvent?: (event: MediaEvent) => void }): StageAudioController {
  let state = IDLE;
  let generation = 0;
  let announcements = 0;
  let controller: AbortController | null = null;
  let timers: unknown[] = [];
  let startedAt = 0;
  let window: { startMs: number; endMs: number } | null = null;
  const listeners = new Set<() => void>();
  const set = (next: Partial<StageAudioState>, announce?: AudioAnnouncement) => {
    state = { ...state, ...next, ...(announce ? { announcement: { id: `${scopeId}:${++announcements}`, kind: announce } } : {}) };
    listeners.forEach((listener) => listener());
  };
  const clearTimers = () => { timers.forEach((handle) => clock.clearTimeout(handle)); timers = []; };
  const halt = () => {
    clearTimers();
    controller?.abort();
    controller = null;
    if (state.playbackId) { try { port.stop(state.playbackId); } catch { /* engine already gone */ } }
  };
  const scope: AudioScope = { id: scopeId, stop: () => { if (state.playbackId) { halt(); set({ status: "paused", playbackId: null, span: null, emphasis: null }, "paused"); } } };
  let release = registerAudioScope(scope);
  const emit = (event: MediaEvent) => { try { onEvent?.(event); } catch { /* telemetry never blocks */ } };
  const unsubscribe = port.subscribe((signal) => {
    if (!("playbackId" in signal) || signal.playbackId !== state.playbackId || !state.stage || !state.cueId || !state.text) return;
    const base = { stage: state.stage, playbackId: signal.playbackId, cueId: state.cueId };
    const sig = signal as PlaybackSignal;
    switch (sig.type) {
      case "AUDIO_STARTED":
        if (state.status !== "starting" && state.status !== "waiting") return;
        clearTimers();
        set({ status: "playing", emphasis: "segment", span: { start: 0, end: state.text.length }, startLatencyMs: Math.max(0, clock.now() - startedAt) }, "playing");
        emit({ type: "AUDIO_STARTED", ...base });
        return;
      case "AUDIO_CUE": {
        if (state.status !== "playing") return;
        if (window && sig.mediaMs !== undefined && sig.mediaMs >= window.endMs) { halt(); set({ status: "idle", playbackId: null, span: null, emphasis: null }, "ended"); emit({ type: "AUDIO_ENDED", ...base }); return; }
        if (sig.charStart === undefined) return;
        const span = sig.charEnd !== undefined && sig.charEnd > sig.charStart ? graphemeSpan(state.text, sig.charStart, sig.charEnd, state.locale ?? "und") : wordSpanAt(state.text, sig.charStart, state.locale ?? "und");
        if (!span) return;
        set({ span, emphasis: "word" });
        emit({ type: "AUDIO_CUE", ...base, charStart: span.start, charEnd: span.end, ...(sig.mediaMs !== undefined ? { mediaMs: sig.mediaMs } : {}) });
        return;
      }
      case "AUDIO_ENDED":
        clearTimers();
        controller = null;
        set({ status: "idle", playbackId: null, span: null, emphasis: null }, "ended");
        emit({ type: "AUDIO_ENDED", ...base });
        return;
      case "AUDIO_INTERRUPTED": {
        const unstarted = state.status === "starting" || state.status === "waiting";
        clearTimers();
        controller = null;
        set({ status: unstarted ? "unavailable" : "paused", playbackId: null, span: null, emphasis: null }, unstarted ? "unavailable" : "paused");
        emit({ type: "AUDIO_INTERRUPTED", ...base });
      }
    }
  });
  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    play(stage, guidance, context, timing) {
      if (guidance.availability === "restricted") { halt(); set({ ...IDLE, status: "restricted", stage, cueId: guidance.cueId, text: guidance.segment.captionText }, "restricted"); return false; }
      if (!context.explicit && !mayAutoPlay(guidance, context)) return false;
      const capability = port.capabilities(guidance.segment.locale);
      const supported = guidance.segment.source === "authored-media" ? capability.authoredMedia : capability.playback;
      halt();
      const playbackId = `${scopeId}:pb:${++generation}`;
      if (!supported) { set({ ...IDLE, status: "unavailable", stage, cueId: guidance.cueId, text: guidance.segment.captionText, locale: guidance.segment.locale }, "unavailable"); return false; }
      release = claimAudioScope(scope);
      controller = new AbortController();
      startedAt = clock.now();
      window = timing ?? null;
      set({ ...IDLE, status: "starting", stage, cueId: guidance.cueId, playbackId, text: guidance.segment.captionText, locale: guidance.segment.locale, announcement: state.announcement });
      timers.push(clock.setTimeout(() => { if (state.playbackId === playbackId && state.status === "starting") set({ status: "waiting" }); }, AUDIO_WAITING_MS));
      timers.push(clock.setTimeout(() => {
        if (state.playbackId !== playbackId || (state.status !== "starting" && state.status !== "waiting")) return;
        halt();
        set({ status: "idle", playbackId: null, span: null, emphasis: null }, "start-timeout");
      }, AUDIO_START_TIMEOUT_MS));
      try { port.play(guidance.segment, playbackId, controller.signal, timing); } catch { halt(); set({ status: "unavailable", playbackId: null }, "unavailable"); return false; }
      return true;
    },
    stop() { if (!state.playbackId) return; halt(); set({ status: "idle", playbackId: null, span: null, emphasis: null }); },
    background() { if (!state.playbackId) return; halt(); set({ status: "paused", playbackId: null, span: null, emphasis: null }, "paused"); },
    reset(stage) { if (sameStage(stage, state.stage)) return; halt(); state = { ...IDLE, stage }; listeners.forEach((listener) => listener()); },
    dispose() { halt(); unsubscribe(); release(); state = IDLE; listeners.forEach((listener) => listener()); listeners.clear(); },
  };
}
