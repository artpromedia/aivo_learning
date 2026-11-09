"use client";

/**
 * ExplainerPlayer, the client-rendered timed storyboard (ADR 0017; design
 * §11 to §21; board 2g). The server owns the script; this component renders
 * it faithfully: wall-clock playhead (a throttled timer can never drift it),
 * captions = narration cues (on by default, never smaller than 15px),
 * TTS narration through the platform speech path, tier-1 controls always
 * visible at 44px or larger, "Start lesson" always reachable OUTSIDE the
 * stage (rendered by the shell, never by this subtree).
 *
 * Board 2g chrome, all of it inside the player so it survives fullscreen:
 *  - a persistent "Skip to lesson" control in the header, one tap, no
 *    confirmation step, first in the tab order;
 *  - a transcript rail of REAL text beside the stage on wide viewports
 *    (a toggled panel below the stage on narrow ones) whose current line
 *    tracks the playhead, plus a read-the-transcript-aloud control;
 *  - a scene chip strip ("Scene N" + the scene label) with the current
 *    scene marked and every chip seekable.
 *
 * Not a video element and not a Step: no autoplay (this subtree only ever
 * mounts from an explicit learner tap), no scoring, no timers that gate the
 * learner, nothing here can reach mastery, stars or the step machine.
 * Reduced motion re-renders the SAME scenes with cuts instead of fades.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Pause, Play, RotateCcw } from "lucide-react";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import type { ExplainerScript } from "@aivo/lesson-media";
import { cueAt, globalCues, remainingSeconds, sceneAt, wrapCaption } from "@aivo/lesson-media";
import { useReducedMotion } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { useSpeech } from "@/lib/useSpeech";
import { FOCUS_RING, ringStyle } from "../identity";
import { ExplainerSceneView } from "./ExplainerSceneView";

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

/** Focus ring paint for controls that sit ON the dark stage. */
const STAGE_RING = "var(--explainer-accent-text)";

export interface ExplainerPlayerStats {
  watchedPct: number;
  speedUsed: number;
  captionsOn: boolean;
}

export interface ExplainerPlayerProps {
  script: ExplainerScript;
  tutorColor: string;
  /**
   * Contrast-guarded ink for tutor-accented TEXT on light surfaces. Raw
   * tutor hues are for borders and fills; several of them fail AA as small
   * text, so labels use this instead (see identity.tutorInk).
   */
  tutorInk: string;
  tutorName: string;
  largeText: boolean;
  /** Locked-on captions hide the off affordance (captionsPreferred). */
  captionsLocked: boolean;
  reducedMotionPreferred: boolean;
  onComplete: (stats: ExplainerPlayerStats) => void;
  /**
   * Leave the preview for the lesson. Immediate: the player never asks the
   * learner to confirm, and reports the state it was actually in plus the
   * real playhead (5 s bucket) so the server ledger knows how far it got.
   */
  onSkip: (fromState: "playing" | "paused", positionBucket: number) => void;
  onEvent: (eventType: string, payload: Record<string, unknown>) => void;
}

export function ExplainerPlayer({
  script,
  tutorColor,
  tutorInk,
  tutorName,
  largeText,
  captionsLocked,
  reducedMotionPreferred,
  onComplete,
  onSkip,
  onEvent,
}: ExplainerPlayerProps) {
  const t = useTranslations("learner.lesson.explainer");
  const speech = useSpeech();
  // useSpeech hands back a fresh object every render, so anything that
  // depends on it re-subscribes constantly. Keeping a ref means the
  // cancel-on-unmount effect below runs its cleanup ONCE, at unmount,
  // instead of cutting the narration off on every playhead tick.
  const speechRef = React.useRef(speech);
  speechRef.current = speech;
  const [playing, setPlaying] = React.useState(true);
  const [playheadMs, setPlayheadMs] = React.useState(0);
  const [speed, setSpeed] = React.useState<number>(1);
  const [captionsOn, setCaptionsOn] = React.useState(true);
  const [voiceOn, setVoiceOn] = React.useState(true);
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [readingAloud, setReadingAloud] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const sectionRef = React.useRef<HTMLElement | null>(null);
  const fullscreenBtnRef = React.useRef<HTMLButtonElement | null>(null);

  // Canonical hook (Design Program Spec 3): OS signal ∪ render-profile flag.
  const reducedMotion = useReducedMotion(reducedMotionPreferred);
  const cues = React.useMemo(() => globalCues(script), [script]);
  const total = script.totalDurationMs;
  const scene = sceneAt(script, playheadMs);
  const activeCue = cueAt(cues, playheadMs);
  const currentSceneId = script.scenes[scene.index]?.id;

  /** Global start of every scene, so chips and the rail can seek exactly. */
  const sceneStarts = React.useMemo(() => {
    const starts: number[] = [];
    let offset = 0;
    for (const s of script.scenes) {
      starts.push(offset);
      offset += s.durationMs;
    }
    return starts;
  }, [script]);

  // ---- wall-clock playhead (prototype tick(): delta-based, drift-proof) ----
  const lastTickRef = React.useRef<number | null>(null);
  const playingRef = React.useRef(playing);
  playingRef.current = playing;
  const speedRef = React.useRef(speed);
  speedRef.current = speed;
  const doneRef = React.useRef(false);
  React.useEffect(() => {
    const timer = setInterval(() => {
      if (!playingRef.current || doneRef.current) {
        lastTickRef.current = null;
        return;
      }
      const now = performance.now();
      const dt = lastTickRef.current == null ? 100 : Math.min(500, now - lastTickRef.current);
      lastTickRef.current = now;
      setPlayheadMs((ms) => Math.min(total, ms + dt * speedRef.current));
    }, 100);
    return () => clearInterval(timer);
  }, [total]);

  // ---- completion (≥ total → settled final frame; never auto-advances) ----
  const captionsOnRef = React.useRef(captionsOn);
  captionsOnRef.current = captionsOn;
  React.useEffect(() => {
    if (done || playheadMs < total) return;
    doneRef.current = true;
    setDone(true);
    setPlaying(false);
    speechRef.current.cancel();
    onComplete({ watchedPct: 100, speedUsed: speedRef.current, captionsOn: captionsOnRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playheadMs, total, done]);

  // ---- TTS narration: one utterance per cue, never overlapping, and never
  // while the learner asked for the transcript to be read instead.
  const spokenRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!voiceOn || !playing || readingAloud || !activeCue) return;
    const key = `${activeCue.sceneId}:${activeCue.startMs}`;
    if (spokenRef.current === key) return;
    spokenRef.current = key;
    speechRef.current.speak(speakableText(activeCue.text), { rate: 0.95 * speed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCue?.startMs, voiceOn, playing, readingAloud]);
  React.useEffect(() => () => speechRef.current.cancel(), []);

  // The read-aloud control returns to its resting label when the platform
  // reports the utterance ended, so it never claims to still be reading.
  const wasSpeakingRef = React.useRef(false);
  React.useEffect(() => {
    if (speech.speaking) {
      wasSpeakingRef.current = true;
    } else if (wasSpeakingRef.current) {
      wasSpeakingRef.current = false;
      setReadingAloud(false);
    }
  }, [speech.speaking]);

  const seekTo = React.useCallback(
    (ms: number, kind?: "replay10") => {
      const clamped = Math.max(0, Math.min(total, ms));
      setPlayheadMs(clamped);
      spokenRef.current = null;
      speechRef.current.cancel();
      setReadingAloud(false);
      if (clamped < total && doneRef.current) {
        doneRef.current = false;
        setDone(false);
      }
      if (kind === "replay10") onEvent("explainer_replayed", { kind: "10s" });
    },
    [onEvent, total],
  );

  const togglePlay = React.useCallback(() => {
    setPlaying((was) => {
      const next = !was;
      if (!next) speechRef.current.cancel();
      onEvent(next ? "explainer_played" : "explainer_paused", {
        positionBucket: Math.floor(playheadMs / 5000) * 5,
        ...(next ? { variant: reducedMotion ? "reduced_motion" : "standard" } : {}),
      });
      return next;
    });
  }, [onEvent, playheadMs, reducedMotion]);

  const toggleCaptions = React.useCallback(() => {
    if (captionsLocked) return;
    setCaptionsOn((on) => {
      onEvent("explainer_caption_toggled", { on: !on, sizePct: largeText ? 125 : 100 });
      return !on;
    });
  }, [captionsLocked, largeText, onEvent]);

  const cycleSpeed = React.useCallback(() => {
    setSpeed((current) => {
      const next = SPEEDS[(SPEEDS.indexOf(current as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
      onEvent("explainer_speed_changed", { speed: next });
      return next;
    });
  }, [onEvent]);

  const toggleTranscript = React.useCallback(() => {
    setTranscriptOpen((open) => {
      if (!open) onEvent("explainer_transcript_opened", { context: "during" });
      return !open;
    });
  }, [onEvent]);

  /**
   * Leaving is always one tap and always available. Speech stops first so
   * the lesson never starts underneath a talking preview.
   */
  const skipToLesson = React.useCallback(() => {
    speechRef.current.cancel();
    setPlaying(false);
    onSkip(playing ? "playing" : "paused", Math.floor(playheadMs / 5000) * 5);
  }, [onSkip, playing, playheadMs]);

  /**
   * Read the transcript aloud. Audio only ever starts from this tap: the
   * preview pauses first so two voices can never overlap.
   */
  const toggleReadTranscript = React.useCallback(() => {
    if (readingAloud) {
      speechRef.current.cancel();
      setReadingAloud(false);
      return;
    }
    setPlaying(false);
    speechRef.current.cancel();
    const text = script.transcript.map((block) => block.text).join(" ");
    setReadingAloud(speechRef.current.speak(speakableText(text), { rate: 0.95 }));
  }, [readingAloud, script.transcript]);

  // ---- fullscreen (tier 2, design §18/§20): the player section goes
  // fullscreen and carries its own Skip control with it (never fullscreen
  // chrome for Start lesson, that stays outside by contract); Esc exits
  // natively and focus RETURNS to the fullscreen button (design §20).
  const toggleFullscreen = React.useCallback(() => {
    const el = sectionRef.current;
    if (!el || typeof el.requestFullscreen !== "function") return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void el.requestFullscreen().catch(() => {});
    }
  }, []);
  React.useEffect(() => {
    const onChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active) fullscreenBtnRef.current?.focus();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // ---- keyboard map (design §18): guarded so form controls keep their keys.
  // T still toggles the transcript; on wide viewports the rail is already
  // open so the toggle simply has nothing to reveal.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = ((e.target as HTMLElement)?.tagName ?? "").toLowerCase();
      if (["input", "textarea", "select", "button"].includes(tag) || (e.target as HTMLElement)?.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "k") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft" || k === "j") {
        e.preventDefault();
        seekTo(playheadMs - 10_000, "replay10");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekTo(playheadMs + 5_000);
      } else if (k === "c") {
        toggleCaptions();
      } else if (k === "m") {
        setVoiceOn((v) => !v);
      } else if (k === "f") {
        toggleFullscreen();
      } else if (k === "t") {
        toggleTranscript();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playheadMs, seekTo, toggleCaptions, toggleFullscreen, togglePlay, toggleTranscript]);

  const remaining = remainingSeconds(total, playheadMs);
  const captionLines = captionsOn && activeCue ? wrapCaption(activeCue.text, largeText ? 28 : 32, 2) : [];
  const positionLabel = fmtClock(playheadMs);
  const durationLabel = fmtClock(total);
  // Captions never render below 15px (board 2g). The ramp is expressed in
  // real breakpoint steps rather than a percentage of the inherited font
  // size, which resolved to almost nothing and always clamped to the floor.
  const captionSizeClass = largeText
    ? "text-lg sm:text-xl lg:text-2xl"
    : "text-base sm:text-lg lg:text-xl";

  const transcriptRail = (
    <aside
      aria-label={t("transcript")}
      className={cn(
        "min-w-0 flex-col gap-2 rounded-lg border border-subtle bg-white p-4 lg:flex",
        transcriptOpen ? "flex" : "hidden",
      )}
    >
      <h5 className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("transcriptHeading")}</h5>
      <ol role="list" className="m-0 flex max-h-[320px] list-none flex-col gap-0.5 overflow-y-auto p-0 lg:max-h-[420px]">
        {script.transcript.map((block, index) => {
          const current = block.sceneId === currentSceneId;
          return (
            <li key={block.sceneId}>
              <button
                type="button"
                aria-current={current || undefined}
                onClick={() => seekTo(block.startMs)}
                className={cn(
                  "block min-h-[44px] w-full rounded-md px-2.5 py-2 text-left text-sm leading-relaxed hover:bg-surface",
                  current ? "font-bold" : "font-semibold text-body",
                  FOCUS_RING,
                )}
                style={{
                  background: current ? `color-mix(in srgb, ${tutorColor} 10%, white)` : undefined,
                  color: current ? tutorInk : undefined,
                  ...ringStyle(tutorColor),
                }}
              >
                {t("transcriptLine", { n: index + 1, text: block.text })}
              </button>
            </li>
          );
        })}
      </ol>
      {speech.supported && (
        <button
          type="button"
          onClick={toggleReadTranscript}
          aria-pressed={readingAloud}
          className={cn(
            "mt-auto flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-subtle bg-white px-4 text-sm font-extrabold text-ink hover:bg-surface",
            FOCUS_RING,
          )}
          style={ringStyle(tutorColor)}
        >
          <LearnerUiIcon name="volume" className="size-4" />
          {readingAloud ? t("stopTranscriptAloud") : t("readTranscriptAloud")}
        </button>
      )}
    </aside>
  );

  return (
    <section
      ref={sectionRef}
      role="group"
      aria-label={t("a11yPlayer", { tutor: tutorName })}
      className={cn(
        "grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start",
        isFullscreen && "bg-white p-4",
      )}
    >
      <div className="flex min-w-0 flex-col gap-2.5">
        {/* ---- header: what this is, and the way out ---------------------- */}
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-md border text-xl"
            style={{ borderColor: `color-mix(in srgb, ${tutorColor} 35%, white)`, background: `color-mix(in srgb, ${tutorColor} 8%, white)` }}
          >
            {script.tutorEmoji}
          </span>
          <div className="min-w-0 flex-1">
            <h4 className={cn("truncate font-heading font-bold text-ink", largeText ? "text-lg" : "text-lg")}>
              {script.lessonTitle}
            </h4>
            <p className="text-xs font-bold text-muted">{t("optionalIntro")}</p>
          </div>
          <button
            type="button"
            onClick={skipToLesson}
            className={cn(
              "min-h-[48px] shrink-0 rounded-pill border bg-white px-5 text-sm font-extrabold",
              FOCUS_RING,
            )}
            style={{
              borderColor: `color-mix(in srgb, ${tutorColor} 35%, white)`,
              color: tutorInk,
              ...ringStyle(tutorColor),
            }}
          >
            {t("skipToLesson")} <span aria-hidden>→</span>
          </button>
        </div>

        {/* ---- dark stage -------------------------------------------------- */}
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{ aspectRatio: "16 / 9", background: "linear-gradient(160deg, var(--explainer-field-from), var(--explainer-field-to))" }}
        >
          {/* Tap-to-toggle surface: a real button, but a REDUNDANT one (the
              control bar's play/pause + the Space/K shortcuts are the primary
              paths), so it stays out of the tab order. */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={playing ? t("pause") : t("play")}
            onClick={togglePlay}
            className="absolute inset-0 z-[1] cursor-default appearance-none border-0 bg-transparent p-0"
          />
          <ExplainerSceneView
            scene={script.scenes[scene.index]}
            localMs={playheadMs - scene.startMs}
            reducedMotion={reducedMotion}
            largeText={largeText}
            tutorColor={tutorColor}
          />
          {!playing && !done && (
            <div className="pointer-events-none absolute inset-0 z-[1] grid place-items-center bg-black/25">
              <span className="rounded-pill px-5 py-2.5 text-base font-extrabold text-white" style={{ background: "rgba(10,8,20,0.75)" }}>
                {t("pausedLine")}
              </span>
            </div>
          )}
          {captionLines.length > 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[64px] z-[2] flex justify-center px-4">
              <p
                data-testid="explainer-caption"
                className={cn("max-w-[92%] rounded-md px-4 py-2 text-center font-bold text-white", captionSizeClass)}
                style={{
                  background: "var(--explainer-caption-scrim)",
                  lineHeight: 1.35,
                }}
              >
                {captionLines.map((line, i) => (
                  <span key={i} className="block">{line}</span>
                ))}
              </p>
            </div>
          )}

          {/* ---- control bar on the stage (board 2g). One row on narrow
              screens so it can never wrap past the clipped stage edge. ---- */}
          <div className="absolute inset-x-2 bottom-2 z-[3] flex items-center gap-1.5 sm:inset-x-3 sm:bottom-3 sm:flex-wrap sm:gap-2">
            <StageButton
              label={playing ? t("pause") : t("play")}
              pressed={playing}
              onClick={togglePlay}
            >
              {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            </StageButton>
            <input
              type="range"
              min={0}
              max={total}
              step={1000}
              value={Math.round(playheadMs)}
              onChange={(e) => seekTo(Number(e.currentTarget.value))}
              aria-valuetext={t("a11ySeek", {
                position: positionLabel,
                duration: durationLabel,
                current: scene.index + 1,
                label: scene.label,
              })}
              className="explainer-seek h-11 min-w-[80px] flex-1 accent-current"
              style={{ color: "var(--explainer-accent)" }}
            />
            <span className="hidden text-xs font-extrabold text-white/85 sm:inline">
              {t("sceneCount", { current: scene.index + 1, total: script.scenes.length })}
            </span>
            {captionsLocked ? (
              <span className="flex shrink-0 items-center gap-1.5 rounded-pill bg-white/15 px-3 py-1 text-xs font-extrabold text-white">
                <span aria-hidden>CC</span>
                <span className="hidden sm:inline">{t("captionsOnChip")}</span>
              </span>
            ) : (
              <StageChip
                label={captionsOn ? t("captionsOnChip") : t("captionsOffChip")}
                pressed={captionsOn}
                onClick={toggleCaptions}
                glyph="CC"
              />
            )}
            <StageChip
              label={t("replay10")}
              onClick={() => seekTo(playheadMs - 10_000, "replay10")}
              glyph={<RotateCcw className="size-3.5" aria-hidden />}
            />
            {reducedMotion && (
              <span
                data-testid="explainer-reduced-motion-chip"
                className="hidden rounded-pill bg-white/15 px-3 py-1 text-xs font-extrabold text-white sm:inline"
              >
                {t("reducedMotionOn")} <span aria-hidden>✓</span>
              </span>
            )}
          </div>
        </div>

        {/* ---- scene chips ------------------------------------------------ */}
        <ul role="list" aria-label={t("sceneStrip")} className="m-0 flex list-none gap-2 overflow-x-auto p-0">
          {script.scenes.map((s, index) => {
            const current = index === scene.index;
            return (
              <li key={s.id} className="min-w-[128px] flex-1">
                <button
                  type="button"
                  aria-current={current || undefined}
                  onClick={() => seekTo(sceneStarts[index])}
                  className={cn("min-h-[44px] w-full rounded-lg border-2 px-2.5 py-2 text-left", FOCUS_RING)}
                  style={{
                    borderColor: current ? tutorColor : "var(--border-subtle, #E2E8F0)",
                    background: current ? `color-mix(in srgb, ${tutorColor} 10%, white)` : "#fff",
                    ...ringStyle(tutorColor),
                  }}
                >
                  <span className="block text-xs font-extrabold uppercase tracking-wide text-muted">
                    {t("sceneNumber", { n: index + 1 })}
                  </span>
                  <span
                    className={cn("block text-xs font-extrabold", !current && "text-body")}
                    style={current ? { color: tutorInk } : undefined}
                  >
                    {s.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* ---- secondary controls ----------------------------------------- */}
        <div className="flex items-center gap-2">
          <ControlButton label={t("speed")} tutorColor={tutorColor} tutorInk={tutorInk} onClick={cycleSpeed}>
            <span aria-hidden className="text-xs font-black">{speed}×</span>
          </ControlButton>
          <ControlButton
            label={t("soundToggle")}
            pressed={voiceOn}
            tutorColor={tutorColor}
            tutorInk={tutorInk}
            onClick={() => setVoiceOn((v) => !v)}
          >
            <LearnerUiIcon name={voiceOn ? "volume" : "volumeOff"} className="size-4" />
          </ControlButton>
          {/* The rail is permanent from lg up, so its toggle only exists
              where it has something to reveal. */}
          <ControlButton
            label={t("transcript")}
            expanded={transcriptOpen}
            tutorColor={tutorColor}
            tutorInk={tutorInk}
            onClick={toggleTranscript}
            className="lg:hidden"
          >
            <span aria-hidden className="text-xs font-black">T</span>
          </ControlButton>
          <ControlButton
            label={isFullscreen ? t("exitFullscreen") : t("fullscreen")}
            pressed={isFullscreen}
            tutorColor={tutorColor}
            tutorInk={tutorInk}
            onClick={toggleFullscreen}
            buttonRef={fullscreenBtnRef}
          >
            <span aria-hidden className="text-sm font-black">⛶</span>
          </ControlButton>
          <div className="ml-auto flex items-center gap-3">
            {/* Only the scene change is announced. The countdown sits beside
                it as plain text: a live region on a per-second value would
                talk over everything else. */}
            <span aria-live="polite" className="text-xs font-extrabold text-muted">
              {t("sceneOf", { current: scene.index + 1, total: script.scenes.length, label: scene.label })}
            </span>
            <span className="text-xs font-bold text-muted-faint">{t("remaining", { seconds: remaining })}</span>
          </div>
        </div>
      </div>

      {transcriptRail}
    </section>
  );
}

/** Round control that sits on the dark stage: white face, 44px target. */
function StageButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-white text-base font-extrabold text-ink", FOCUS_RING)}
      style={ringStyle(STAGE_RING)}
    >
      {children}
    </button>
  );
}

/**
 * Pill control on the stage. The accessible name is always the full label;
 * the label text itself shows from `sm` up, where the bar has room for it.
 */
function StageChip({
  label,
  pressed,
  glyph,
  onClick,
}: {
  label: string;
  pressed?: boolean;
  glyph: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill bg-white/15 px-3 text-xs font-extrabold text-white hover:bg-white/25",
        FOCUS_RING,
      )}
      style={ringStyle(STAGE_RING)}
    >
      <span aria-hidden>{glyph}</span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function ControlButton({
  label,
  pressed,
  expanded,
  tutorColor,
  tutorInk,
  onClick,
  children,
  buttonRef,
  className,
}: {
  label: string;
  pressed?: boolean;
  expanded?: boolean;
  tutorColor: string;
  tutorInk: string;
  onClick: () => void;
  children: React.ReactNode;
  buttonRef?: React.Ref<HTMLButtonElement>;
  className?: string;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      onClick={onClick}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full border bg-white text-base transition hover:bg-surface",
        FOCUS_RING,
        className,
      )}
      style={{
        borderColor: "var(--border-subtle, #E2E8F0)",
        color: tutorInk,
        ...ringStyle(tutorColor),
      }}
    >
      {children}
    </button>
  );
}

function fmtClock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Fraction glyphs to words so TTS reads them naturally. */
function speakableText(text: string): string {
  return text
    .replace(/½/g, " one half")
    .replace(/¼/g, " one fourth")
    .replace(/¾/g, " three fourths")
    .replace(/⅓/g, " one third")
    .replace(/⅔/g, " two thirds");
}

// Reduced-motion detection lives in the canonical @aivo/learner-ui
// useReducedMotion hook (Design Program Spec 3, one source of truth).
