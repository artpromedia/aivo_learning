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
import type { ClientBandActivity, ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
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

type BandRendererProps = {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: BandActivityProps["sound"];
  ladder: ReturnType<typeof useSupportLadder>;
  register: ReturnType<typeof resolveRegister>["register"];
  prefersReducedMotion?: boolean;
  singleSwitch?: boolean;
  speak?: BandActivityProps["speak"];
  level: NonNullable<BandActivityProps["level"]>;
};

/**
 * One renderer per band kind in the content-pack union: a new kind fails
 * typecheck here until it has a web renderer, and `StepActivity` gates on
 * the same map, so the gate and the renderer cannot drift.
 */
const WEB_BAND_RENDERERS: { [K in ClientBandActivity["kind"]]: (p: BandRendererProps) => React.ReactNode } = {
  mathlab: (p) => <MathBandActivity key={p.scene.sceneId} {...p} />,
  novaMath: (p) => <NovaMathBand {...p} />,
  fracline: (p) => <FractionLine {...p} />,
  angle: (p) => <AngleTool {...p} />,
  balance: (p) => <BalanceAlgebra {...p} />,
  coordplot: (p) => <CoordinatePlane {...p} />,
  evidence: (p) => <EvidenceHighlighter {...p} />,
  funcgraph: (p) => <FunctionGrapher {...p} />,
  timeline: (p) => <Timeline {...p} level={p.level} />,
  casefile: (p) => <Casefile {...p} level={p.level} />,
  classify: (p) => <Classify {...p} level={p.level} />,
  mapgrid: (p) => <MapGrid {...p} level={p.level} />,
  datachart: (p) => <DataChartTask {...p} level={p.level} />,
  flow: (p) => <FlowDiagram {...p} level={p.level} />,
  program: (p) => <PixelProgram {...p} level={p.level} />,
  algoviz: (p) => <AlgoViz {...p} level={p.level} />,
  fairtest: (p) => <FairTestLab {...p} />,
  particles: (p) => <Particles {...p} />,
  atoms: (p) => <Atoms {...p} />,
  forces: (p) => <Forces {...p} />,
  wave: (p) => <Wave {...p} />,
  circuit: (p) => <Circuit {...p} />,
  linkdiagram: (p) => <LinkDiagram {...p} />,
  labeldiagram: (p) => <LabelDiagram {...p} />,
  design: (p) => <DesignLoop {...p} />,
  lever: (p) => <Lever {...p} />,
  orbit: (p) => <Orbit {...p} />,
  punnett: (p) => <Punnett {...p} />,
  observe: (p) => <Observe {...p} />,
  compose: (p) => <Compose {...p} prefersReducedMotion={p.prefersReducedMotion} />,
  organizer: (p) => <Organizer {...p} prefersReducedMotion={p.prefersReducedMotion} />,
  trace: (p) => <Trace {...p} prefersReducedMotion={p.prefersReducedMotion} />,
  soundbox: (p) => <Soundbox {...p} />,
  reader: (p) => <Reader {...p} />,
  annotate: (p) => <Annotate {...p} />,
  listen: (p) => <Listen {...p} />,
  rehearse: (p) => <Rehearse {...p} />,
  converse: (p) => <Converse {...p} />,
};

export const WEB_BAND_ACTIVITY_KINDS = Object.keys(WEB_BAND_RENDERERS) as ReadonlyArray<ClientBandActivity["kind"]>;

export function isWebBandActivityKind(kind: unknown): kind is ClientBandActivity["kind"] {
  return typeof kind === "string" && Object.prototype.hasOwnProperty.call(WEB_BAND_RENDERERS, kind);
}

export function BandActivity({ scene, learnerAgeBand, level = "STANDARD", singleSwitch, prefersReducedMotion, speak, tutor, awaitingNext, sound, onSubmit, onLearnerEvent, onStuck, online, hostVerdict, hostUnavailable, hostPending }: BandActivityProps) {
  const ladder = useSupportLadder({ scene, onSubmit, onLearnerEvent, onStuck, sound, online, hostVerdict, hostUnavailable, hostPending });
  const reg = resolveRegister({ learnerAge: learnerAgeBand ?? null, contentBand: scene.band });
  const props = { scene, tutor, awaitingNext, sound, ladder, register: reg.register, prefersReducedMotion, singleSwitch, speak };

  const kind = scene.bandActivity?.kind;
  const activity = isWebBandActivityKind(kind) ? WEB_BAND_RENDERERS[kind]({ ...props, level }) : null;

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
