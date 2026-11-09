"use client";

/**
 * BrainVisualizationFallback — static final-frame render (doc 06 §14).
 *
 * The complete composition (both brains, lit dots, quiet stream + check node, labels) with ZERO
 * animation — for share surfaces, print, SSR-first paint, and email art. Same components, no
 * separate asset; the learner name is real text, never baked into an image (doc 10).
 */

import * as React from "react";
import type { ProfileCategory, VisualSignature } from "@/lib/brain-clone";
import { TwoBrainsVisual } from "./TwoBrainsVisual";

export interface BrainVisualizationFallbackProps {
  learnerFirstName: string;
  visualSignature: VisualSignature;
  revealedRegions: ProfileCategory[];
  revealRatio?: number;
  onDark?: boolean;
}

export function BrainVisualizationFallback({
  learnerFirstName,
  visualSignature,
  revealedRegions,
  revealRatio = 1,
  onDark = false,
}: BrainVisualizationFallbackProps) {
  return (
    <TwoBrainsVisual
      learnerFirstName={learnerFirstName}
      visualSignature={visualSignature}
      revealRatio={revealRatio}
      revealedRegions={revealedRegions}
      reducedMotion
      building={false}
      animate={false}
      onDark={onDark}
    />
  );
}

export default BrainVisualizationFallback;
