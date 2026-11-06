import * as React from "react";
import { View } from "react-native";
import type { ClientBandActivity, ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { resolveRegister, type AgeBand } from "@aivo/learner-ui/presentation";
import type { AnswerRequest, AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { useSupportLadderCore, type StuckSupport, type UseSupportLadderCoreInput } from "@/components/learner/stage/band/useSupportLadderCore";
import { useTranslations } from "@mobile/i18n";
import { AngleToolNative } from "./AngleToolNative";
import { BalanceAlgebraNative } from "./BalanceAlgebraNative";
import { BandSupportRailNative } from "./BandSupportRailNative";
import { CoordinatePlaneNative } from "./CoordinatePlaneNative";
import { FractionLineNative } from "./FractionLineNative";
import { FunctionGrapherNative } from "./FunctionGrapherNative";
import { EvidenceHighlighterNative } from "./EvidenceHighlighterNative";
import { NovaMathBandNative } from "./NovaMathBandNative";
import { MathBandActivityNative } from "./MathWorkbenchNative";
import { FairTestLabNative } from "./FairTestLabNative";
import { ParticlesNative } from "./ParticlesNative";
import { AtomsNative } from "./AtomsNative";
import { ForcesNative } from "./ForcesNative";
import { WaveNative } from "./WaveNative";
import { CircuitNative } from "./CircuitNative";
import { LinkDiagramNative } from "./LinkDiagramNative";
import { LabelDiagramNative } from "./LabelDiagramNative";
import { DesignLoopNative } from "./DesignLoopNative";
import { LeverNative } from "./LeverNative";
import { OrbitNative } from "./OrbitNative";
import { PunnettNative } from "./PunnettNative";
import { ObserveNative } from "./ObserveNative";
import { P4NativeSupportRail } from "./P4NativeSupportRail";

const P4_NATIVE_KINDS = new Set([
  "fairtest", "particles", "atoms", "forces", "wave", "circuit", "linkdiagram",
  "labeldiagram", "design", "lever", "orbit", "punnett", "observe",
]);
import { ComposeNative } from "../literacy/ComposeNative";
import { OrganizerNative } from "../literacy/OrganizerNative";
import { TraceNative } from "../literacy/TraceNative";
import { AnnotateNative, ListenNative, ReaderNative, SoundboxNative } from "../literacy/ReadingNative";
import { ConverseNative, RehearseNative } from "../literacy/SpeechNative";
import { TimelineNative } from "./TimelineNative";
import { CasefileNative } from "./CasefileNative";
import { ClassifyNative } from "./ClassifyNative";
import { MapGridNative } from "./MapGridNative";
import { DataChartTaskNative } from "./DataChartTaskNative";
import { FlowDiagramNative } from "./FlowDiagramNative";
import { PixelProgramNative } from "./PixelProgramNative";
import { AlgoVizNative } from "./AlgoVizNative";

export interface BandActivityNativeProps {
  scene: ClientSceneSpec;
  learnerAgeBand?: AgeBand | null;
  singleSwitch?: boolean;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
    opts?: { hintsUsed?: number },
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  onStuck?: () => Promise<StuckSupport | null | void> | StuckSupport | null | void;
  online?: boolean;
  hostVerdict?: UseSupportLadderCoreInput["hostVerdict"];
  hostUnavailable?: boolean;
  hostPending?: boolean;
  onDiscardUnverified?: () => void;
  prefersReducedMotion?: boolean;
  level?: "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
}

const silentSound = { cue: () => undefined };

type NativeBandShared = {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: ReturnType<typeof useSupportLadderCore>;
  t: ReturnType<typeof useTranslations>;
  sound: typeof silentSound;
  register: NonNullable<ReturnType<typeof resolveRegister>["register"]>;
  prefersReducedMotion?: boolean;
  singleSwitch?: boolean;
  level: NonNullable<BandActivityNativeProps["level"]>;
};

/**
 * One native renderer per band kind in the content-pack union: a new kind
 * fails typecheck here until it has a native renderer, and the lesson-shell
 * gate reads the same map, so gate and renderer cannot drift.
 */
const NATIVE_BAND_RENDERERS: { [K in ClientBandActivity["kind"]]: (p: NativeBandShared) => React.ReactNode } = {
  mathlab: (p) => <MathBandActivityNative key={p.scene.sceneId} {...p} />,
  novaMath: (p) => <NovaMathBandNative {...p} />,
  fracline: (p) => <FractionLineNative {...p} />,
  angle: (p) => <AngleToolNative {...p} />,
  balance: (p) => <BalanceAlgebraNative {...p} />,
  coordplot: (p) => <CoordinatePlaneNative {...p} />,
  evidence: (p) => <EvidenceHighlighterNative {...p} />,
  funcgraph: (p) => <FunctionGrapherNative {...p} />,
  timeline: (p) => <TimelineNative {...p} />,
  casefile: (p) => <CasefileNative {...p} />,
  classify: (p) => <ClassifyNative {...p} />,
  mapgrid: (p) => <MapGridNative {...p} />,
  datachart: (p) => <DataChartTaskNative {...p} />,
  flow: (p) => <FlowDiagramNative {...p} />,
  program: (p) => <PixelProgramNative {...p} />,
  algoviz: (p) => <AlgoVizNative {...p} />,
  fairtest: (p) => <FairTestLabNative {...p} />,
  particles: (p) => <ParticlesNative {...p} />,
  atoms: (p) => <AtomsNative {...p} />,
  forces: (p) => <ForcesNative {...p} />,
  wave: (p) => <WaveNative {...p} />,
  circuit: (p) => <CircuitNative {...p} />,
  linkdiagram: (p) => <LinkDiagramNative {...p} />,
  labeldiagram: (p) => <LabelDiagramNative {...p} />,
  design: (p) => <DesignLoopNative {...p} />,
  lever: (p) => <LeverNative {...p} />,
  orbit: (p) => <OrbitNative {...p} />,
  punnett: (p) => <PunnettNative {...p} />,
  observe: (p) => <ObserveNative {...p} />,
  compose: (p) => <ComposeNative {...p} />,
  organizer: (p) => <OrganizerNative {...p} />,
  trace: (p) => <TraceNative {...p} />,
  soundbox: (p) => <SoundboxNative {...p} />,
  reader: (p) => <ReaderNative {...p} />,
  annotate: (p) => <AnnotateNative {...p} />,
  listen: (p) => <ListenNative {...p} />,
  rehearse: (p) => <RehearseNative {...p} />,
  converse: (p) => <ConverseNative {...p} />,
};

export const BAND_ACTIVITY_KINDS = Object.keys(NATIVE_BAND_RENDERERS) as ReadonlyArray<ClientBandActivity["kind"]>;

export function isNativeBandActivityKind(kind: unknown): kind is ClientBandActivity["kind"] {
  return typeof kind === "string" && Object.prototype.hasOwnProperty.call(NATIVE_BAND_RENDERERS, kind);
}

export function BandActivityNative(props: BandActivityNativeProps) {
  const { scene, learnerAgeBand, singleSwitch, tutor, awaitingNext, onAnswer, onLearnerEvent, onStuck, online, hostVerdict, hostUnavailable, hostPending, prefersReducedMotion, level = "STANDARD" } = props;
  const reg = resolveRegister({ learnerAge: learnerAgeBand ?? null, contentBand: scene.band });
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  const ladder = useSupportLadderCore({
    scene,
    onSubmit: (response, opts) => onAnswer(response, "tap", opts),
    onLearnerEvent,
    onStuck,
    sound: silentSound,
    online,
    hostVerdict,
    hostUnavailable,
    hostPending,
    t: t as unknown as (key: string, values?: Record<string, string | number>) => string,
    tStage: tStage as unknown as (key: string, values?: Record<string, string | number>) => string,
  });
  const shared = {
    scene,
    tutor,
    awaitingNext,
    ladder,
    t,
    sound: silentSound,
    register: reg.register ?? "g35",
    prefersReducedMotion,
    singleSwitch,
    level,
  };

  const kind = scene.bandActivity?.kind;
  const activity = isNativeBandActivityKind(kind) ? NATIVE_BAND_RENDERERS[kind](shared) : null;

  return (
    <View style={{ width: "100%" }}>
      {activity}
      {P4_NATIVE_KINDS.has(scene.bandActivity?.kind ?? "")
        ? <P4NativeSupportRail ladder={ladder} tutor={tutor} online={online} register={shared.register} />
        : <BandSupportRailNative ladder={ladder} tutor={tutor} online={online} />}
    </View>
  );
}
