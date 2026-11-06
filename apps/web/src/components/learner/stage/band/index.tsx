"use client";

/**
 * BandActivity — dispatches a `bandActivity` scene to its flagship
 * interface component (Session 3 §3). Every branch is a SceneSpec-driven
 * component with a full interaction loop, judged by the scene's
 * deterministic answer rule.
 *
 * The host also owns the support ladder (`useSupportLadder`) and renders
 * it below the interface: the hint cards, the feedback banner, and the
 * "I'm stuck" walk. State lives here so a miss that auto-reveals the
 * nudge and a later "I'm stuck" tap share one ladder — the tap goes to
 * `another`, never back to the hint the learner already has.
 */
import * as React from "react";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { resolveRegister, type AgeBand } from "@aivo/learner-ui/presentation";
import type { AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { AngleTool } from "./AngleTool";
import { BalanceAlgebra } from "./BalanceAlgebra";
import { BandSupportRail } from "./BandSupportRail";
import { CoordinatePlane } from "./CoordinatePlane";
import { EvidenceHighlighter } from "./EvidenceHighlighter";
import { FractionLine } from "./FractionLine";
import { FunctionGrapher } from "./FunctionGrapher";
import { NovaMathBand } from "./NovaMathBand";
import { MathBandActivity } from "./MathBandActivity";
import { FairTestLab } from "./FairTestLab";
import { Particles } from "./Particles";
import { Atoms } from "./Atoms";
import { Forces } from "./Forces";
import { Wave } from "./Wave";
import { Circuit } from "./Circuit";
import { LinkDiagram } from "./LinkDiagram";
import { LabelDiagram } from "./LabelDiagram";
import { DesignLoop } from "./DesignLoop";
import { Lever } from "./Lever";
import { Orbit } from "./Orbit";
import { Punnett } from "./Punnett";
import { Observe } from "./Observe";
import { Compose } from "../literacy/Compose";
import { Organizer } from "../literacy/Organizer";
import { Trace } from "../literacy/Trace";
import { Annotate, Listen, Reader, Soundbox } from "../literacy/Reading";
import { Converse, Rehearse } from "../literacy/Speech";
import { Timeline } from "./Timeline";
import { Casefile } from "./Casefile";
import { Classify } from "./Classify";
import { MapGrid } from "./MapGrid";
import { DataChartTask } from "./DataChartTask";
import { FlowDiagram } from "./FlowDiagram";
import { PixelProgram } from "./PixelProgram";
import { AlgoViz } from "./AlgoViz";
import { useSupportLadder, type BandSubmitResult, type StuckSupport } from "./useSupportLadder";

export interface BandActivityProps {
  /** The wire scene (no expected values / tolerance / missing corner). */
  scene: ClientSceneSpec;
  learnerAgeBand?: AgeBand | null;
  level?: "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
  singleSwitch?: boolean;
  prefersReducedMotion?: boolean;
  speak?: (text: string, opts?: { lang?: string }) => void;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  /** Submit for SERVER grading; resolves with the verdict (null = none landed). */
  onSubmit: (
    response: { sceneResponse: SceneResponse },
    opts: { hintsUsed: number },
  ) => Promise<BandSubmitResult | void> | BandSubmitResult | void;
  /** LearnerEvent stream sink (Session 4) — stage_help_request lives here. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  /** "I'm stuck": the SERVER's next support rung for this step (records the hint level, returns the stored nudge / another way). */
  onStuck?: () => Promise<StuckSupport | null | void> | StuckSupport | null | void;
  /** D01 §1: the host's connectivity (online loss vs offline copy for an unverified response). */
  online?: boolean;
  /** D01 §1: the verdict the HOST landed for this step's last attempt (the reconnect resend of the same key; fix 9: `restored` when the host resent a restored attempt itself — applied to the fresh ladder). */
  hostVerdict?: { attemptKey: string; verdict: NonNullable<Exclude<BandSubmitResult, AnswerNotSent>>; restored?: boolean } | null;
  /** D01 §1: the host card shows the definitive refusal + exit; no "Send it again" into the same refusal. */
  hostUnavailable?: boolean;
  /** D01 §1 (fix 4): the host's own resend of this step's attempt is on the wire — interfaces and the rail's retry lock. */
  hostPending?: boolean;
}

export function BandActivity({ scene, learnerAgeBand, level = "STANDARD", singleSwitch, prefersReducedMotion, speak, tutor, awaitingNext, sound, onSubmit, onLearnerEvent, onStuck, online, hostVerdict, hostUnavailable, hostPending }: BandActivityProps) {
  const ladder = useSupportLadder({ scene, onSubmit, onLearnerEvent, onStuck, sound, online, hostVerdict, hostUnavailable, hostPending });
  const reg = resolveRegister({ learnerAge: learnerAgeBand ?? null, contentBand: scene.band });
  const props = { scene, tutor, awaitingNext, sound, ladder, register: reg.register, prefersReducedMotion, singleSwitch, speak };

  const activity = (() => {
    switch (scene.bandActivity?.kind) {
      case "mathlab":
        return <MathBandActivity key={scene.sceneId} {...props} />;
      case "novaMath":
        return <NovaMathBand {...props} />;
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
      case "timeline":
        return <Timeline {...props} level={level} />;
      case "casefile":
        return <Casefile {...props} level={level} />;
      case "classify":
        return <Classify {...props} level={level} />;
      case "mapgrid":
        return <MapGrid {...props} level={level} />;
      case "datachart":
        return <DataChartTask {...props} level={level} />;
      case "flow":
        return <FlowDiagram {...props} level={level} />;
      case "program":
        return <PixelProgram {...props} level={level} />;
      case "algoviz":
        return <AlgoViz {...props} level={level} />;
      case "fairtest":
        return <FairTestLab {...props} />;
      case "particles":
        return <Particles {...props} />;
      case "atoms":
        return <Atoms {...props} />;
      case "forces":
        return <Forces {...props} />;
      case "wave":
        return <Wave {...props} />;
      case "circuit":
        return <Circuit {...props} />;
      case "linkdiagram":
        return <LinkDiagram {...props} />;
      case "labeldiagram":
        return <LabelDiagram {...props} />;
      case "design":
        return <DesignLoop {...props} />;
      case "lever":
        return <Lever {...props} />;
      case "orbit":
        return <Orbit {...props} />;
      case "punnett":
        return <Punnett {...props} />;
      case "observe":
        return <Observe {...props} />;
      case "compose":
        return <Compose {...props} prefersReducedMotion={prefersReducedMotion} />;
      case "organizer":
        return <Organizer {...props} prefersReducedMotion={prefersReducedMotion} />;
      case "trace":
        return <Trace {...props} prefersReducedMotion={prefersReducedMotion} />;
      case "soundbox":
        return <Soundbox {...props} />;
      case "reader":
        return <Reader {...props} />;
      case "annotate":
        return <Annotate {...props} />;
      case "listen":
        return <Listen {...props} />;
      case "rehearse":
        return <Rehearse {...props} />;
      case "converse":
        return <Converse {...props} />;
      default:
        return null;
    }
  })();

  if (!activity) return null;

  return (
    <div data-register={reg.register} data-content-band={scene.band} data-prefers-reduced-motion={prefersReducedMotion}>
      {activity}
      <BandSupportRail ladder={ladder} tutor={tutor} online={online} />
    </div>
  );
}

export type { BandFeedback, BandHelpCard, BandHelpRung, BandHostLanding, BandLanding, BandSubmitResult, StuckSupport, SupportLadder } from "./useSupportLadder";
export { useSupportLadder } from "./useSupportLadder";
