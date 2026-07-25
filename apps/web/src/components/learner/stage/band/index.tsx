"use client";

/**
 * BandActivity — dispatches a `bandActivity` scene to its flagship
 * interface component (Session 3 §3). Every branch is a SceneSpec-driven
 * component with a full interaction loop, judged by the scene's
 * deterministic answer rule.
 */
import * as React from "react";
import type { SceneSpec } from "@aivo/content-pack";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { AngleTool } from "./AngleTool";
import { BalanceAlgebra } from "./BalanceAlgebra";
import { CoordinatePlane } from "./CoordinatePlane";
import { EvidenceHighlighter } from "./EvidenceHighlighter";
import { FractionLine } from "./FractionLine";
import { FunctionGrapher } from "./FunctionGrapher";

export interface BandActivityProps {
  scene: SceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  onSubmit: (response: { sceneResponse: Record<string, unknown> }, opts: { hintsUsed: number }) => void;
}

export function BandActivity(props: BandActivityProps) {
  switch (props.scene.bandActivity?.kind) {
    case "fracline":
      return <FractionLine {...props} />;
    case "angle":
      return <AngleTool {...props} />;
    case "balance":
      return <BalanceAlgebra {...props} />;
    case "coordplot":
      return <CoordinatePlane {...props} />;
    case "evidence":
      return <EvidenceHighlighter {...props} />;
    case "funcgraph":
      return <FunctionGrapher {...props} />;
    default:
      return null;
  }
}
