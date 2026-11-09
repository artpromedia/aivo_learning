"use client";

/**
 * TwoBrainsVisual — the parent-facing "AIVO Main Brain → learner Learning Brain" composition.
 *
 * Recomposed from the shared visual kit (design handoff BC-P0): MainBrainVisual (left) +
 * BrainTransferStream (center) + LearnerBrainVisual (right). Keeps the original public interface
 * so existing call sites keep working, while upgrading the visual language to the boarded design:
 *   • the source brain is labeled "AIVO Main Brain — The shared teaching foundation";
 *   • the stream microlabel reads "synthesizes & personalizes →" (copy law, doc 11 — parent copy
 *     never says clone/copy);
 *   • the learner brain lights only evidenced regions and carries the learner's own hue.
 *
 * Accessibility: the SVGs are decorative (aria-hidden); ALL meaning is carried by the visible
 * captions and the screen-reader narration rendered by the parent component. Honors
 * prefers-reduced-motion: static cross-fade only (doc 05).
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import styles from "./BrainExperience.module.css";
import type { ProfileCategory, VisualSignature } from "@/lib/brain-clone";
import { CATEGORY_COLOR } from "./brain-visual";
import { MainBrainVisual } from "./MainBrainVisual";
import { LearnerBrainVisual } from "./LearnerBrainVisual";
import { BrainTransferStream, type StreamChip } from "./BrainTransferStream";

export interface TwoBrainsVisualProps {
  learnerFirstName: string;
  visualSignature: VisualSignature;
  /** 0..1 — how far the personalization has progressed (completed stages / total). */
  revealRatio: number;
  /** Categories whose evidence has transferred so far (their region lights up). */
  revealedRegions: ProfileCategory[];
  reducedMotion: boolean;
  /** True while a live build is actively running (drives the directional stream animation). */
  building: boolean;
  /** Traveling insight chips (≤3) shown on the stream while building/replaying. */
  chips?: StreamChip[];
  /** True renders labels for the dark hero panel. */
  onDark?: boolean;
  /** Force-disable all animation (static fallback / SSR / share). */
  animate?: boolean;
}

export function TwoBrainsVisual({
  learnerFirstName,
  visualSignature,
  revealRatio,
  revealedRegions,
  reducedMotion,
  building,
  chips = [],
  onDark = false,
  animate = true,
}: TwoBrainsVisualProps) {
  const t = useTranslations("parent.learnerProfile.brain.story");
  const ratio = Math.max(0, Math.min(1, revealRatio));
  const settled = ratio >= 0.98 && !building;

  const primaryText = onDark ? "text-white" : "text-ink";
  const secondaryText = onDark ? "text-white/70" : "text-muted";
  const captionText = onDark ? "text-white/60" : "text-muted";

  return (
    <div className={`${styles.visual} relative w-full`} data-motion={reducedMotion ? "reduced" : "full"}>
      {/* Fluid tracks (≈200:220:200 at full width) so the composition scales to ANY
          container — the profile-tab embed is ~300px; fixed pixel tracks overflowed it
          and the learner brain landed on top of the neighboring text column. */}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(64px,1.1fr)_minmax(0,1fr)] items-center gap-2 sm:gap-4">
        <div className={`${styles.brain} flex min-w-0 justify-center`}>
          <MainBrainVisual
            size={200}
            animate={animate && !settled}
            reducedMotion={reducedMotion}
          />
        </div>
        <div className="min-w-0 self-stretch">
          <BrainTransferStream
            active={building || (animate && !settled)}
            intensity={0.35 + ratio * 0.65}
            chips={chips}
            reducedMotion={reducedMotion || !animate}
            quiet={settled}
          />
        </div>
        <div className="flex min-w-0 justify-center">
          <LearnerBrainVisual
            visualSignature={visualSignature}
            revealRatio={ratio}
            revealedRegions={revealedRegions}
            size={200}
            animate={animate}
            reducedMotion={reducedMotion}
          />
        </div>
      </div>

      {/* visible labels — meaning is in text, not colour (doc 08); same tracks as the
          graphics so each caption sits under its brain at every width */}
      <div className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(64px,1.1fr)_minmax(0,1fr)] items-start gap-2 text-center sm:gap-4">
        <div className="min-w-0">
          <div className={`text-sm font-extrabold ${primaryText}`}>{t("warm.sourceLabel")}</div>
          <div className={`text-xs ${secondaryText}`}>{t("warm.sourceSub")}</div>
        </div>
        <div aria-hidden className={`min-w-0 self-center text-xs font-bold uppercase tracking-wide ${captionText}`}>
          {t("warm.stream")}
        </div>
        <div className="min-w-0">
          <div className={`text-sm font-extrabold ${primaryText}`}>{t("warm.learnerLabel", { name: learnerFirstName })}</div>
          <div className={`text-xs ${secondaryText}`}>
            {ratio >= 0.98
              ? t("warm.formed")
              : t("warm.forming")}
          </div>
        </div>
      </div>
    </div>
  );
}

export { CATEGORY_COLOR };
