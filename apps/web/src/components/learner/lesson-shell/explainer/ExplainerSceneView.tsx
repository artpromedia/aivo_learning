"use client";

/**
 * Deterministic scene renderer for the explainer's dark stage (ADR 0017;
 * design §17; board 2g). Every visual is typed: fraction bars, sentences,
 * code traces and text are drawn by THIS layer, never by generated pixels.
 *
 * Reduced motion renders the SAME scene with the SAME stepped reveals,
 * timed to the same narration beats, with every fade replaced by a cut
 * (design §16). It is a first-class variant, not a degraded branch: no
 * element is dropped, no reveal is skipped, nothing flashes or loops.
 *
 * Colors come from the design-tokens "explainer" set (CSS custom
 * properties emitted by packages/design-tokens) plus the tutor accent.
 * Durations come from the --dur-* tokens.
 */
import * as React from "react";
import type { ExplainerScene } from "@aivo/lesson-media";

const ACCENT = "var(--explainer-accent)";
const ACCENT_TEXT = "var(--explainer-accent-text)";
const ACCENT_2 = "var(--explainer-accent-secondary)";
const MUTED = "var(--explainer-text-muted)";

export interface ExplainerSceneViewProps {
  scene: ExplainerScene;
  /** Milliseconds into the scene (drives beat-timed reveals). */
  localMs: number;
  reducedMotion: boolean;
  largeText: boolean;
  tutorColor: string;
}

/** How many cues have begun. Element reveals are keyed to narration beats. */
function beatsShown(scene: ExplainerScene, localMs: number): number {
  return scene.cues.filter((c) => localMs >= c.atMs).length;
}

export function ExplainerSceneView({ scene, localMs, reducedMotion, largeText, tutorColor }: ExplainerSceneViewProps) {
  const beats = beatsShown(scene, localMs);
  /**
   * Reveal step for the nth element of a staged group. Clamped to the last
   * narration beat so a scene with more elements than cues still shows all
   * of its content: the same content either way, only the timing steps.
   */
  const step = (index: number): number => Math.min(index, Math.max(0, scene.cues.length - 1));
  const appear = (index: number): React.CSSProperties => {
    const on = beats > step(index);
    return {
      opacity: on ? 1 : 0,
      transform: reducedMotion || !on ? "none" : "translateY(0)",
      // Reduced motion: a cut. The element is simply there on its beat,
      // with no crossfade and no transform to animate.
      transition: reducedMotion
        ? "none"
        : "opacity var(--dur-base, 300ms) ease-out, transform var(--dur-base, 300ms) ease-out",
    };
  };

  const visual = scene.visual;
  return (
    <div
      data-motion={reducedMotion ? "cut" : "crossfade"}
      className="flex h-full w-full flex-col items-center justify-center gap-4 px-6 pb-[18%] pt-4 text-center"
    >
      {/* pb-[18%]: the caption-safe bottom band, nothing essential below it. */}
      {visual?.type === "tutor" && (
        <div style={appear(0)} className="grid place-items-center">
          <span aria-hidden className="text-[64px] leading-none">{visual.emoji}</span>
        </div>
      )}
      {visual?.type === "goalCard" && (
        <div
          style={{ ...appear(0), borderColor: ACCENT }}
          className="max-w-[520px] rounded-[16px] border-2 bg-white/5 px-6 py-4"
        >
          <span aria-hidden className="mr-2" style={{ color: ACCENT_2 }}>✓</span>
          <span className={largeText ? "text-[22px] font-bold" : "text-[18px] font-bold"} style={{ color: ACCENT_TEXT }}>
            {visual.text}
          </span>
        </div>
      )}
      {visual?.type === "chips" && (
        <div className="flex max-w-[560px] flex-wrap items-center justify-center gap-2.5">
          {visual.items.map((item, i) => (
            <span
              key={item}
              style={{ ...appear(i), borderColor: "var(--explainer-control-outline)" }}
              className="rounded-pill border bg-white/5 px-4 py-2 text-[15px] font-extrabold"
            >
              <span aria-hidden className="mr-1.5" style={{ color: ACCENT_2 }}>✓</span>
              <span style={{ color: ACCENT_TEXT }}>{item}</span>
            </span>
          ))}
        </div>
      )}
      {visual?.type === "bars" && (
        <div className="flex w-full max-w-[480px] flex-col gap-4" style={appear(0)}>
          {visual.bars.map((bar) => (
            <div key={bar.label} className="flex flex-col gap-1.5">
              <span className="text-left text-[13px] font-extrabold" style={{ color: MUTED }}>{bar.label}</span>
              <div className="flex gap-[3px]" role="img" aria-label={bar.label}>
                {Array.from({ length: bar.den }, (_, i) => (
                  <div
                    key={i}
                    className="h-9 flex-1 first:rounded-l-md last:rounded-r-md"
                    style={{
                      background: i < bar.fill ? tutorColor : "rgba(255,255,255,0.10)",
                      boxShadow: i < bar.fill ? `0 0 0 1.5px ${tutorColor}` : "inset 0 0 0 1px rgba(255,255,255,0.14)",
                      transition: reducedMotion ? "none" : "background var(--dur-fast, 200ms) ease-out",
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {visual?.type === "sentence" && (
        <p className="max-w-[560px]" style={appear(0)}>
          {visual.words.map((word, i) => (
            <span
              key={`${word}-${i}`}
              className={largeText ? "mx-1 text-[24px] font-bold" : "mx-1 text-[20px] font-bold"}
              style={{ color: visual.hot?.includes(i) ? ACCENT_2 : ACCENT_TEXT }}
            >
              {word}
            </span>
          ))}
        </p>
      )}
      {visual?.type === "scene" && (
        <div style={appear(0)} className="flex flex-col items-center gap-3">
          <span aria-hidden className="text-[56px] leading-none">{visual.emoji}</span>
          <span className="max-w-[480px] text-[16px] font-bold" style={{ color: ACCENT_TEXT }}>{visual.caption}</span>
        </div>
      )}
      {visual?.type === "compare" && (
        <div className="flex w-full max-w-[520px] flex-col items-center gap-3">
          <div className="flex w-full items-stretch justify-center gap-4">
            <div style={appear(0)} className="flex-1 rounded-[14px] border border-white/15 bg-white/5 px-4 py-4 text-[17px] font-bold" >
              <span style={{ color: ACCENT_TEXT }}>{visual.left}</span>
            </div>
            <div
              style={{ ...appear(1), borderColor: ACCENT }}
              className="flex-1 rounded-[14px] border-2 bg-white/5 px-4 py-4 text-[17px] font-bold"
            >
              <span style={{ color: ACCENT_TEXT }}>{visual.right}</span>
            </div>
          </div>
          <div style={appear(Math.max(0, beatsCap(scene) - 1))} className="text-[15px] font-extrabold" >
            <span aria-hidden className="mr-1.5" style={{ color: ACCENT_2 }}>✓</span>
            <span style={{ color: ACCENT_TEXT }}>{visual.verdict}</span>
          </div>
        </div>
      )}
      {visual?.type === "codeTrace" && (
        <div className="flex w-full max-w-[420px] flex-col gap-2" style={appear(0)}>
          {visual.blocks.map((block, i) => (
            <div
              key={`${block}-${i}`}
              className="min-h-[44px] rounded-[10px] border px-4 py-2.5 text-left font-mono text-[14px] font-bold"
              style={{
                borderColor: beats > i ? ACCENT : "var(--explainer-control-outline)",
                color: ACCENT_TEXT,
                background: "rgba(255,255,255,0.05)",
              }}
            >
              <span className="mr-2 inline-block w-5 text-right" style={{ color: MUTED }}>{i + 1}</span>
              {block}
            </div>
          ))}
          {visual.runLine && (
            <div style={appear(Math.max(0, beatsCap(scene) - 1))} className="mt-1 rounded-[10px] bg-black/40 px-4 py-2 text-left font-mono text-[14px] font-bold" >
              <span style={{ color: ACCENT_2 }}>▸ {visual.runLine}</span>
            </div>
          )}
        </div>
      )}
      {visual?.type === "keyIdeas" && (
        <div className="flex w-full max-w-[520px] flex-col gap-2.5">
          {visual.items.map((item, i) => (
            <div
              key={item}
              style={{ ...appear(i), borderColor: "var(--explainer-control-outline)" }}
              className="rounded-[14px] border bg-white/5 px-5 py-3 text-[16px] font-bold"
            >
              <span style={{ color: ACCENT_TEXT }}>{item}</span>
            </div>
          ))}
        </div>
      )}
      {!visual && (
        <p style={appear(0)} className="max-w-[560px] text-[20px] font-bold" >
          <span style={{ color: ACCENT_TEXT }}>{scene.cues[Math.max(0, beats - 1)]?.text ?? scene.cues[0]?.text}</span>
        </p>
      )}
      {scene.onScreenText.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {scene.onScreenText.map((word) => (
            <span
              key={word}
              className={largeText ? "rounded-pill px-4 py-1.5 text-[16px] font-extrabold" : "rounded-pill px-3.5 py-1 text-[14px] font-extrabold"}
              style={{ background: "rgba(167,139,250,0.18)", border: "1px solid rgba(167,139,250,0.45)", color: ACCENT_TEXT }}
            >
              {word}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function beatsCap(scene: ExplainerScene): number {
  return scene.cues.length;
}
