"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { ToolPanel } from "./ToolPanel";

/**
 * Quiet timer (design handoff D5, board 3b: "Sit with a soft glow").
 *
 * It is called a timer because that is the word a learner reaches for, but it
 * counts NOTHING. There is no number on this screen, no bar filling up, no
 * end, and no automatic stop. The glow is the whole interface: something to
 * rest your eyes on while you sit, and a button for when you are done.
 *
 * Deliberately absent, because every one of them turns sitting still into a
 * task with a score: elapsed seconds, a target duration, a progress ring, a
 * "well done, you managed N minutes" line, and any record of how long anybody
 * sat here. Nothing on this screen is measured, so nothing about it can be
 * held against a learner later.
 *
 * The pulse is a keyframe animation declared only inside a no-preference
 * block. With reduced motion the glow is simply still, and the copy says so.
 */
export interface QuietTimerProps {
  onDone: () => void;
}

export function QuietTimer({ onDone }: QuietTimerProps) {
  const t = useTranslations("learner.calm");
  const reduceMotion = useMediaFlag("(prefers-reduced-motion: reduce)", false);

  return (
    <ToolPanel title={t("quietTimer.title")} emoji={<LearnerUiIcon name="timer" />} doneLabel={t("done")} onDone={onDone}>
      <style>{`@media (prefers-reduced-motion: no-preference){@keyframes calmQuietGlow{0%,100%{opacity:.45;transform:scale(.94)}50%{opacity:.9;transform:scale(1.04)}}}`}</style>
      <div className="grid h-[240px] place-items-center">
        <div
          data-testid="quiet-glow"
          data-motion={reduceMotion ? "still" : "glow"}
          aria-hidden
          className="size-[190px] rounded-full bg-gradient-primary opacity-70 blur-[2px]"
          style={
            reduceMotion
              ? undefined
              : { animation: "calmQuietGlow calc(var(--dur-xslow) * 6) ease-in-out infinite" }
          }
        />
      </div>
      <p className="mt-2 text-lg font-semibold text-muted">{t("quietTimer.body")}</p>
      <p className="mt-1.5 text-sm font-bold text-muted-faint">{t("quietTimer.noCount")}</p>
      {reduceMotion ? (
        <p className="mt-2 text-sm font-semibold text-muted-faint">{t("quietTimer.stillNote")}</p>
      ) : null}
    </ToolPanel>
  );
}
