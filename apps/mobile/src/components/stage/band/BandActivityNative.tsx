import * as React from "react";
import { View } from "react-native";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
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

  let activity: React.ReactNode = null;
  switch (scene.bandActivity?.kind) {
    case "mathlab":
      activity = <MathBandActivityNative key={scene.sceneId} {...shared} />;
      break;
    case "novaMath":
      activity = <NovaMathBandNative {...shared} />;
      break;
    case "fracline":
      activity = <FractionLineNative {...shared} />;
      break;
    case "angle":
      activity = <AngleToolNative {...shared} />;
      break;
    case "balance":
      activity = <BalanceAlgebraNative {...shared} />;
      break;
    case "coordplot":
      activity = <CoordinatePlaneNative {...shared} />;
      break;
    case "evidence":
      activity = <EvidenceHighlighterNative {...shared} />;
      break;
    case "funcgraph":
      activity = <FunctionGrapherNative {...shared} />;
      break;
    case "timeline":
      activity = <TimelineNative {...shared} />;
      break;
    case "casefile":
      activity = <CasefileNative {...shared} />;
      break;
    case "classify":
      activity = <ClassifyNative {...shared} />;
      break;
    case "mapgrid":
      activity = <MapGridNative {...shared} />;
      break;
    case "datachart":
      activity = <DataChartTaskNative {...shared} />;
      break;
    case "flow":
      activity = <FlowDiagramNative {...shared} />;
      break;
    case "program":
      activity = <PixelProgramNative {...shared} />;
      break;
    case "algoviz":
      activity = <AlgoVizNative {...shared} />;
      break;
    case "fairtest": activity = <FairTestLabNative {...shared} />; break;
    case "particles": activity = <ParticlesNative {...shared} />; break;
    case "atoms": activity = <AtomsNative {...shared} />; break;
    case "forces": activity = <ForcesNative {...shared} />; break;
    case "wave": activity = <WaveNative {...shared} />; break;
    case "circuit": activity = <CircuitNative {...shared} />; break;
    case "linkdiagram": activity = <LinkDiagramNative {...shared} />; break;
    case "labeldiagram": activity = <LabelDiagramNative {...shared} />; break;
    case "design": activity = <DesignLoopNative {...shared} />; break;
    case "lever": activity = <LeverNative {...shared} />; break;
    case "orbit": activity = <OrbitNative {...shared} />; break;
    case "punnett": activity = <PunnettNative {...shared} />; break;
    case "observe": activity = <ObserveNative {...shared} />; break;
    case "compose":
      activity = <ComposeNative {...shared} />;
      break;
    case "organizer":
      activity = <OrganizerNative {...shared} />;
      break;
    case "trace":
      activity = <TraceNative {...shared} />;
      break;
    case "soundbox":
      activity = <SoundboxNative {...shared} />;
      break;
    case "reader":
      activity = <ReaderNative {...shared} />;
      break;
    case "annotate":
      activity = <AnnotateNative {...shared} />;
      break;
    case "listen":
      activity = <ListenNative {...shared} />;
      break;
    case "rehearse":
      activity = <RehearseNative {...shared} />;
      break;
    case "converse":
      activity = <ConverseNative {...shared} />;
      break;
    default:
      return null;
  }

  return (
    <View style={{ width: "100%" }}>
      {activity}
      {P4_NATIVE_KINDS.has(scene.bandActivity?.kind ?? "")
        ? <P4NativeSupportRail ladder={ladder} tutor={tutor} online={online} register={shared.register} />
        : <BandSupportRailNative ladder={ladder} tutor={tutor} online={online} />}
    </View>
  );
}
