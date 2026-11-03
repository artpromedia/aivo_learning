"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Volume2, VolumeX } from "lucide-react";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { useSpeech } from "@/lib/useSpeech";
import { ToolPanel } from "./ToolPanel";

/**
 * Breathe (design handoff D5, board 3c).
 *
 * IN AND OUT. That is the whole cadence.
 *
 * The screen this replaces ran a four-count in, a four-count HOLD, a
 * four-count out, and a sixty-second countdown that stopped the learner
 * whether or not they were finished. Both are gone on purpose:
 *
 *   · A hold is a breath-control instruction. This surface is a menu of calm
 *     options a child opens alone, so it asks for nothing anybody has to be
 *     coached through, and it never asks anyone to stop breathing.
 *   · A countdown turns a break into a task with a deadline. There is no
 *     timer here, no seconds anywhere in the DOM, and no automatic stop. The
 *     learner leaves when the learner is done.
 *
 * MOTION. The growing circle is a keyframe animation declared ONLY inside a
 * `prefers-reduced-motion: no-preference` block, the repo's standard shape
 * (see BreakOverlay), so a device that asks for less motion never has the
 * animation defined at all. In that case the circle changes in two discrete
 * steps instead, driven by the same phase state that drives the words, and
 * the surface says so rather than looking broken.
 *
 * The cadence is TEXT FIRST. The phrase is a polite live region, so the
 * rhythm reaches a screen-reader user exactly as it reaches a sighted one;
 * the circle is decoration on top of it.
 */

/**
 * Half a breath. The keyframe cycle below is exactly twice this, expressed
 * from the motion tokens (--dur-xslow is 1000ms), so the words and the circle
 * stay on the same rhythm. Change one and change the other.
 */
const HALF_CYCLE_MS = 4000;

export interface BreatheProps {
  onDone: () => void;
}

export function Breathe({ onDone }: BreatheProps) {
  const t = useTranslations("learner.calm");
  const reduceMotion = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const { speak, cancel, supported: speechSupported } = useSpeech();
  const [phase, setPhase] = React.useState<"in" | "out">("in");
  // Voice cue is OFF until the learner asks for it. Nothing on this surface
  // makes a sound on its own.
  const [voice, setVoice] = React.useState(false);

  React.useEffect(() => {
    const id = window.setInterval(
      () => setPhase((p) => (p === "in" ? "out" : "in")),
      HALF_CYCLE_MS,
    );
    return () => window.clearInterval(id);
  }, []);

  const phrase = phase === "in" ? t("breathe.in") : t("breathe.out");

  React.useEffect(() => {
    if (!voice) return;
    speak(phrase);
  }, [voice, phrase, speak]);

  React.useEffect(() => () => cancel(), [cancel]);

  const toggleVoice = () => {
    setVoice((on) => {
      if (on) cancel();
      return !on;
    });
  };

  // Reduced motion: two sizes, no transition, no animation. Full motion: one
  // base size the keyframes scale.
  const steppedSize = phase === "in" ? 176 : 116;

  return (
    <ToolPanel title={t("breathe.title")} emoji={<LearnerUiIcon name="waves" />} doneLabel={t("done")} onDone={onDone}>
      {/* Keyframes exist ONLY when motion is welcome, so reduced motion gets
          the stepped rendering rather than a suppressed animation. */}
      <style>{`@media (prefers-reduced-motion: no-preference){@keyframes calmBreatheCycle{0%{transform:scale(.62)}50%{transform:scale(1)}100%{transform:scale(.62)}}}`}</style>

      <div className="flex flex-col items-center">
        <div className="grid h-[260px] w-full place-items-center">
          <div
            data-testid="breathe-circle"
            data-phase={phase}
            data-motion={reduceMotion ? "stepped" : "smooth"}
            className="grid place-items-center rounded-full bg-gradient-primary text-white shadow-purple"
            style={
              reduceMotion
                ? { width: steppedSize, height: steppedSize, transition: "none" }
                : {
                    width: 176,
                    height: 176,
                    animation:
                      "calmBreatheCycle calc(var(--dur-xslow) * 8) ease-in-out infinite",
                  }
            }
          >
            <span className="px-3 font-heading text-xl font-bold leading-tight" aria-hidden>
              {phrase}
            </span>
          </div>
        </div>

        {/* The cadence itself. Text first, announced politely. */}
        <p role="status" aria-live="polite" className="sr-only">
          {phrase}
        </p>

        <p className="mt-5 text-lg font-semibold text-muted">{t("breathe.line")}</p>
        <p className="mt-1.5 text-sm font-bold text-muted-faint">{t("breathe.noTimer")}</p>

        {reduceMotion ? (
          <p data-testid="breathe-stepped-note" className="mt-2 text-sm font-semibold text-muted-faint">
            {t("breathe.steppedNote")}
          </p>
        ) : null}

        {speechSupported ? (
          <button
            type="button"
            onClick={toggleVoice}
            aria-pressed={voice}
            className="mt-5 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-subtle bg-white px-6 py-3 text-base font-bold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {voice ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            {voice ? t("breathe.voiceOn") : t("breathe.voiceOff")}
          </button>
        ) : null}
      </div>
    </ToolPanel>
  );
}
