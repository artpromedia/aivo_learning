"use client";

/**
 * ExplainerPlayer — the client-rendered timed storyboard (ADR 0017;
 * design §11–§21). The server owns the script; this component renders it
 * faithfully: wall-clock playhead (a throttled timer can never drift it),
 * captions = narration cues (on by default), TTS narration through the
 * platform speech path, tier-1 controls always visible, "Start lesson"
 * always reachable OUTSIDE the stage (rendered by the parent card).
 *
 * Not a video element and not a Step: no autoplay, no scoring, no timers
 * that gate the learner. Reduced motion follows the OS signal ∪ the
 * render profile and re-renders the SAME scenes with opacity-only steps.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ExplainerScript } from "@aivo/lesson-media";
import { cueAt, globalCues, remainingSeconds, sceneAt, wrapCaption } from "@aivo/lesson-media";
import { useReducedMotion } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { useSpeech } from "@/lib/useSpeech";
import { FOCUS_RING, ringStyle } from "../identity";
import { ExplainerSceneView } from "./ExplainerSceneView";

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

export interface ExplainerPlayerStats {
  watchedPct: number;
  speedUsed: number;
  captionsOn: boolean;
}

export interface ExplainerPlayerProps {
  script: ExplainerScript;
  tutorColor: string;
  tutorName: string;
  largeText: boolean;
  /** Locked-on captions hide the off affordance (captionsPreferred). */
  captionsLocked: boolean;
  reducedMotionPreferred: boolean;
  onComplete: (stats: ExplainerPlayerStats) => void;
  onEvent: (eventType: string, payload: Record<string, unknown>) => void;
}

export function ExplainerPlayer({
  script,
  tutorColor,
  tutorName,
  largeText,
  captionsLocked,
  reducedMotionPreferred,
  onComplete,
  onEvent,
}: ExplainerPlayerProps) {
  const t = useTranslations("learner.lesson.explainer");
  const speech = useSpeech();
  const [playing, setPlaying] = React.useState(true);
  const [playheadMs, setPlayheadMs] = React.useState(0);
  const [speed, setSpeed] = React.useState<number>(1);
  const [captionsOn, setCaptionsOn] = React.useState(true);
  const [voiceOn, setVoiceOn] = React.useState(true);
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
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
    speech.cancel();
    onComplete({ watchedPct: 100, speedUsed: speedRef.current, captionsOn: captionsOnRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playheadMs, total, done]);

  // ---- TTS narration: one utterance per cue, never overlapping ----
  const spokenRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!voiceOn || !playing || !activeCue) return;
    const key = `${activeCue.sceneId}:${activeCue.startMs}`;
    if (spokenRef.current === key) return;
    spokenRef.current = key;
    speech.speak(speakableText(activeCue.text), { rate: 0.95 * speed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCue?.startMs, voiceOn, playing]);
  React.useEffect(() => () => speech.cancel(), [speech]);

  const seekTo = React.useCallback(
    (ms: number, kind?: "replay10") => {
      const clamped = Math.max(0, Math.min(total, ms));
      setPlayheadMs(clamped);
      spokenRef.current = null;
      speech.cancel();
      if (clamped < total && doneRef.current) {
        doneRef.current = false;
        setDone(false);
      }
      if (kind === "replay10") onEvent("explainer_replayed", { kind: "10s" });
    },
    [onEvent, speech, total],
  );

  const togglePlay = React.useCallback(() => {
    setPlaying((was) => {
      const next = !was;
      if (!next) speech.cancel();
      onEvent(next ? "explainer_played" : "explainer_paused", {
        positionBucket: Math.floor(playheadMs / 5000) * 5,
      });
      return next;
    });
  }, [onEvent, playheadMs, speech]);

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

  // ---- fullscreen (tier 2, design §18/§20): the player section goes
  // fullscreen (never fullscreen-only chrome for Start lesson — that stays
  // outside by contract); Esc exits natively and focus RETURNS to the
  // fullscreen button (design §20 focus restoration).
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
        setTranscriptOpen((open) => {
          if (!open) onEvent("explainer_transcript_opened", { context: "during" });
          return !open;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEvent, playheadMs, seekTo, toggleCaptions, toggleFullscreen, togglePlay]);

  const remaining = remainingSeconds(total, playheadMs);
  const captionLines = captionsOn && activeCue ? wrapCaption(activeCue.text, largeText ? 28 : 32, 2) : [];
  const positionLabel = fmtClock(playheadMs);
  const durationLabel = fmtClock(total);

  return (
    <section
      ref={sectionRef}
      role="group"
      aria-label={t("a11yPlayer", { tutor: tutorName })}
      className={cn("flex flex-col gap-2.5", isFullscreen && "justify-center bg-white p-4")}
    >
      {/* ---- dark stage -------------------------------------------------- */}
      <div
        className="relative w-full overflow-hidden rounded-[14px]"
        style={{ aspectRatio: "16 / 9", background: "linear-gradient(160deg, var(--explainer-field-from), var(--explainer-field-to))" }}
      >
        {/* Tap-to-toggle surface: a real button, but a REDUNDANT one (the
            controls bar's play/pause + the Space/K shortcuts are the primary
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
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/25">
            <span className="rounded-pill px-5 py-2.5 text-[15px] font-extrabold text-white" style={{ background: "rgba(10,8,20,0.75)" }}>
              {t("pausedLine")}
            </span>
          </div>
        )}
        {captionLines.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[6%] flex justify-center px-4">
            <p
              className="max-w-[92%] rounded-[6px] px-3 py-1.5 text-center font-bold text-white"
              style={{
                background: "var(--explainer-caption-scrim)",
                fontSize: largeText ? "clamp(17px, 5.5%, 24px)" : "clamp(15px, 4.4%, 21px)",
                lineHeight: 1.35,
              }}
            >
              {captionLines.map((line, i) => (
                <span key={i} className="block">{line}</span>
              ))}
            </p>
          </div>
        )}
      </div>

      {/* ---- controls (tier 1 + inline tier 2 ≥768) ----------------------- */}
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <ControlButton
          label={playing ? t("pause") : t("play")}
          pressed={playing}
          primary
          tutorColor={tutorColor}
          onClick={togglePlay}
        >
          <span aria-hidden>{playing ? "❚❚" : "▶"}</span>
        </ControlButton>
        <ControlButton label={t("replay10")} tutorColor={tutorColor} onClick={() => seekTo(playheadMs - 10_000, "replay10")}>
          <span aria-hidden className="text-[13px] font-black">↺10</span>
        </ControlButton>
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
          className="explainer-seek h-11 min-w-[70px] flex-1 accent-current"
          style={{ color: tutorColor }}
        />
        {!captionsLocked && (
          <ControlButton label={t("captions")} pressed={captionsOn} tutorColor={tutorColor} onClick={toggleCaptions}>
            <span aria-hidden className="text-[12px] font-black">CC</span>
          </ControlButton>
        )}
        <ControlButton label={t("speed")} tutorColor={tutorColor} onClick={cycleSpeed}>
          <span aria-hidden className="text-[12px] font-black">{speed}×</span>
        </ControlButton>
        <ControlButton label={t("soundToggle")} pressed={voiceOn} tutorColor={tutorColor} onClick={() => setVoiceOn((v) => !v)}>
          <span aria-hidden>{voiceOn ? "🔊" : "🔇"}</span>
        </ControlButton>
        <ControlButton
          label={t("transcript")}
          pressed={transcriptOpen}
          tutorColor={tutorColor}
          onClick={() =>
            setTranscriptOpen((open) => {
              if (!open) onEvent("explainer_transcript_opened", { context: "during" });
              return !open;
            })
          }
        >
          <span aria-hidden className="text-[12px] font-black">T</span>
        </ControlButton>
        <ControlButton
          label={isFullscreen ? t("exitFullscreen") : t("fullscreen")}
          pressed={isFullscreen}
          tutorColor={tutorColor}
          onClick={toggleFullscreen}
          buttonRef={fullscreenBtnRef}
        >
          <span aria-hidden className="text-[14px] font-black">⛶</span>
        </ControlButton>
      </div>

      <div className="flex items-center justify-between px-0.5" aria-live="polite">
        <span className="text-[12.5px] font-extrabold text-muted">
          {t("sceneOf", { current: scene.index + 1, total: script.scenes.length, label: scene.label })}
        </span>
        <span className="text-[12px] font-bold text-muted-faint">{t("remaining", { seconds: remaining })}</span>
      </div>

      {transcriptOpen && (
        <div className="max-h-[300px] overflow-y-auto rounded-[14px] border border-subtle bg-white p-2" role="region" aria-label={t("transcript")}>
          {script.transcript.map((block) => {
            const current = block.sceneId === script.scenes[scene.index].id;
            return (
              <button
                key={block.sceneId}
                type="button"
                aria-current={current || undefined}
                onClick={() => seekTo(block.startMs)}
                className={cn(
                  "block w-full rounded-[8px] px-3 py-2 text-left text-[13px] leading-relaxed hover:bg-surface",
                  FOCUS_RING,
                )}
                style={{
                  borderLeft: `3px solid ${current ? tutorColor : "transparent"}`,
                  background: current ? "color-mix(in srgb, " + tutorColor + " 7%, transparent)" : undefined,
                  ...ringStyle(tutorColor),
                }}
              >
                <span className="font-extrabold" style={{ color: tutorColor }}>
                  {fmtClock(block.startMs)} · {block.label}
                </span>{" "}
                <span className="font-semibold text-body">{block.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ControlButton({
  label,
  pressed,
  primary,
  tutorColor,
  onClick,
  children,
  buttonRef,
}: {
  label: string;
  pressed?: boolean;
  primary?: boolean;
  tutorColor: string;
  onClick: () => void;
  children: React.ReactNode;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "grid shrink-0 place-items-center rounded-full border transition",
        primary ? "size-12 text-[17px] text-white" : "size-11 bg-white text-[15px] hover:bg-surface",
        FOCUS_RING,
      )}
      style={{
        borderColor: primary ? tutorColor : "var(--border-subtle, #E2E8F0)",
        background: primary ? tutorColor : undefined,
        color: primary ? "#fff" : tutorColor,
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

/** Fraction glyphs → words so TTS reads them naturally. */
function speakableText(text: string): string {
  return text
    .replace(/½/g, " one half")
    .replace(/¼/g, " one fourth")
    .replace(/¾/g, " three fourths")
    .replace(/⅓/g, " one third")
    .replace(/⅔/g, " two thirds");
}

// Reduced-motion detection moved to the canonical @aivo/learner-ui
// useReducedMotion hook (Design Program Spec 3 — one source of truth).
