"use client";

/**
 * LearnerBrainVisual — the forming/complete Learning Brain (design doc 06 §3, boards H1/H2).
 *
 * Same silhouette as the Main Brain, mirrored, tinted by the learner's deterministic hue
 * (`VisualSignature`). Behavior contract:
 *   • fill-opacity .25 + .6·revealRatio; outline dash closes at ratio ≥ .98;
 *   • the 11 category dots light ONLY for `revealedRegions` (colors = CATEGORY_COLOR), unlit dots
 *     stay slate at 50% — "still learning", never filler;
 *   • individual pulse only once mostly formed (ratio > 0.9);
 *   • ratio 0 renders an honest faint wireframe ("nothing built yet").
 * Decorative (`aria-hidden`); the learner label + "n of 11 areas" is real text in the parent.
 */

import * as React from "react";
import type { ProfileCategory, VisualSignature } from "@/lib/brain-clone";
import {
  ALL_CATEGORIES,
  BRAIN_CX,
  BRAIN_CY,
  BRAIN_FOLDS,
  BRAIN_MIDLINE,
  BRAIN_SILHOUETTE,
  BRAIN_VIEWBOX,
  CATEGORY_COLOR,
  DOT_RX,
  DOT_RY,
  MIRROR_TRANSFORM,
  dotPos,
  hsl,
} from "./brain-visual";

export interface LearnerBrainVisualProps {
  visualSignature: VisualSignature;
  /** 0..1 — completed explanatory stages / total. NEVER a model-computation percentage. */
  revealRatio: number;
  revealedRegions: ProfileCategory[];
  size?: number;
  animate?: boolean;
  reducedMotion?: boolean;
  /** The learner brain mirrors the source silhouette by default (faces the stream). */
  mirrored?: boolean;
}

export function LearnerBrainVisual({
  visualSignature,
  revealRatio,
  revealedRegions,
  size = 210,
  animate = true,
  reducedMotion = false,
  mirrored = true,
}: LearnerBrainVisualProps) {
  const ratio = Math.max(0, Math.min(1, revealRatio));
  const revealed = new Set(revealedRegions);
  const primary = visualSignature.primaryHue;
  const accent = visualSignature.accentHues[0] ?? primary + 40;

  // Kept hue math: the brain brightens and tints toward the learner's own hue as it personalizes.
  const learnerFill = hsl(primary, 70, 90 - ratio * 35);
  const learnerStroke = hsl(primary, 75, 55 - ratio * 10);
  const moving = animate && !reducedMotion;
  const formed = ratio >= 0.98;

  return (
    <svg
      viewBox={BRAIN_VIEWBOX}
      style={{ width: "100%", maxWidth: size, height: "auto", overflow: "visible" }}
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <g transform={mirrored ? MIRROR_TRANSFORM : undefined}>
        <path
          d={BRAIN_SILHOUETTE}
          fill={learnerFill}
          fillOpacity={0.25 + ratio * 0.6}
          stroke={learnerStroke}
          strokeWidth="2.5"
          strokeDasharray={formed ? undefined : "10 6"}
          style={{ transition: "fill-opacity 800ms ease-out" }}
        />
        <path d={BRAIN_MIDLINE} stroke={learnerStroke} strokeWidth="2" fill="none" opacity={0.2 + ratio * 0.35} />
        <path
          d={BRAIN_FOLDS}
          stroke={learnerStroke}
          strokeWidth="2"
          fill="none"
          opacity={0.15 + ratio * 0.35}
          strokeLinecap="round"
        />
      </g>

      {/* the 11 category regions — lit only with evidence, unlit = "still learning" */}
      {ALL_CATEGORIES.map((cat, i) => {
        const { x, y } = dotPos(i, ALL_CATEGORIES.length, BRAIN_CX, BRAIN_CY, DOT_RX, DOT_RY);
        const lit = revealed.has(cat);
        return (
          <circle
            key={cat}
            cx={x}
            cy={y}
            r={lit ? 6 : 3.5}
            fill={lit ? CATEGORY_COLOR[cat] : "#CBD5E1"}
            opacity={lit ? 0.95 : 0.5}
            style={{ transition: reducedMotion ? "none" : "opacity 600ms ease-out" }}
          />
        );
      })}

      {/* individual pulse once mostly formed (period = visualSignature.pulseMs) */}
      {ratio > 0.9 && moving && (
        <g transform={mirrored ? MIRROR_TRANSFORM : undefined}>
          <path
            d={BRAIN_SILHOUETTE}
            fill="none"
            stroke={hsl(accent, 85, 60)}
            strokeWidth="2"
            style={{ animation: `bc-pulse ${visualSignature.pulseMs / 1000}s ease-in-out infinite` }}
          />
        </g>
      )}
    </svg>
  );
}

export default LearnerBrainVisual;
