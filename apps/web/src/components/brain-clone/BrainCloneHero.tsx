"use client";

/**
 * BrainCloneHero — §1 hero composition (doc 06 §1, boards H1/H2).
 *
 * Dark violet panel (never full-black, never red) with the status badge, title, helper line,
 * AIVO Main Brain ↔ transfer stream ↔ learner Learning Brain, the 7-segment stepper, and the
 * playback/text controls. Extends the existing watch experience — data flow stays in
 * `BrainCloneWatch`; this is the visual layer only. Failed builds never reach this component
 * (the watch delegates to `BrainErrorState` first); a delayed build renders the honest S5 banner
 * inside the panel with the composition dim and still.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import surface from "@/components/assessment/FlowSurface.module.css";
import styles from "./BrainExperience.module.css";
import { Pause, Play, SkipForward, RotateCcw, FileText } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import type { ProfileCategory, ReadinessReport, Storyboard } from "@/lib/brain-clone";
import { IN_FLIGHT_STATUSES } from "@/lib/brain-clone";
import { TwoBrainsVisual } from "./TwoBrainsVisual";
import { BrainBuildProgress } from "./BrainBuildProgress";
import { BrainBuildStatusBadge } from "./BrainBuildStatusBadge";
import { BrainProcessingDelayedState } from "./BrainProcessingDelayedState";
import type { StreamChip } from "./BrainTransferStream";

export interface BrainCloneHeroProps {
  learnerFirstName: string;
  storyboard: Storyboard;
  readiness: ReadinessReport;
  revealedCount: number;
  revealedRegions: ProfileCategory[];
  chips?: StreamChip[];
  reducedMotion: boolean;
  /** True once the live build has sat on one status past the stall window (S5). */
  delayed?: boolean;
  playing?: boolean;
  showText?: boolean;
  onPauseToggle?: () => void;
  onSkip?: () => void;
  onReplay?: () => void;
  onReadAsText: () => void;
}

export function BrainCloneHero({
  learnerFirstName,
  storyboard,
  readiness,
  revealedCount,
  revealedRegions,
  chips = [],
  reducedMotion,
  delayed = false,
  playing = true,
  showText = false,
  onPauseToggle,
  onSkip,
  onReplay,
  onReadAsText,
}: BrainCloneHeroProps) {
  const t = useTranslations("parent.learnerProfile.brain.story");
  const mode = storyboard.mode;
  const status = readiness.status;
  const live = mode === "live" && IN_FLIGHT_STATUSES.includes(status);
  const ready = status === "review_required";
  const total = storyboard.totalStages;
  const activeStage = storyboard.stages.find((s) => s.indeterminate);
  const atEnd = revealedCount >= total;

  return (
    <div
      className={`${surface.surface} ${styles.hero}`}
      data-workspace-theme="warm"
      data-motion={reducedMotion ? "reduced" : "full"}
    >
      <div className="relative">
        <BrainBuildStatusBadge
          status={status}
          stepIndex={activeStage?.index ?? Math.min(revealedCount, total)}
          stepTotal={total}
          delayed={delayed}
        />
        <h1 className="mt-2 font-heading text-xl font-semibold text-ink sm:text-2xl">{t(live ? "warm.liveTitle" : ready ? "warm.readyTitle" : "warm.replayTitle", { name: learnerFirstName })}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          {t("warm.helper", { name: learnerFirstName })}
        </p>

        <p className="mt-3 border-l-2 border-action pl-3 text-sm text-muted-strong">{t("warm.disclosure")}</p>

        {delayed && (
          <div className="mt-3">
            <BrainProcessingDelayedState
              currentStage={{
                index: activeStage?.index ?? Math.max(1, storyboard.completedStageCount + 1),
                title: activeStage?.title ?? storyboard.stages[storyboard.completedStageCount]?.title ?? "",
              }}
            />
          </div>
        )}

        <div className="mt-4">
          <TwoBrainsVisual
            learnerFirstName={learnerFirstName}
            visualSignature={storyboard.visualSignature}
            revealRatio={revealedCount / total}
            revealedRegions={revealedRegions}
            reducedMotion={reducedMotion || delayed}
            building={live && !delayed}
            chips={delayed ? [] : chips}
            onDark={false}
          />
        </div>

        <div className="mt-4">
          <BrainBuildProgress
            stages={storyboard.stages}
            completedStageCount={mode === "live" ? storyboard.completedStageCount : Math.min(revealedCount, total)}
            activeIndex={mode === "live" && !delayed ? activeStage?.index : undefined}
            mode={mode}
            reducedMotion={reducedMotion}
            onDark={false}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {mode === "replay" && !reducedMotion && (
            <>
              {onPauseToggle && (
                <Button size="sm" shape="rounded" variant="outline" onClick={onPauseToggle}>
                  {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  <span className="ml-1">{t(playing ? "pause" : "play")}</span>
                </Button>
              )}
              {onSkip && !atEnd && (
                <Button size="sm" shape="rounded" variant="outline" onClick={onSkip}>
                  <SkipForward className="size-4" aria-hidden /> <span className="ml-1">{t("warm.skip")}</span>
                </Button>
              )}
              {onReplay && (
                <Button size="sm" shape="rounded" variant="outline" onClick={onReplay}>
                  <RotateCcw className="size-4" aria-hidden /> <span className="ml-1">{t("warm.replay")}</span>
                </Button>
              )}
            </>
          )}
          {mode === "live" && onSkip && !reducedMotion && (
            <Button size="sm" shape="rounded" variant="outline" onClick={onSkip}>
              <SkipForward className="size-4" aria-hidden /> <span className="ml-1">{t("warm.skipAnimation")}</span>
            </Button>
          )}
          <Button size="sm" shape="rounded" variant="outline" onClick={onReadAsText} aria-pressed={showText}>
            <FileText className="size-4" aria-hidden />{" "}
            <span className="ml-1">{t(showText ? "hideText" : "showText")}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export default BrainCloneHero;
