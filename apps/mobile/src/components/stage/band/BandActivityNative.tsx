import * as React from "react";
import { View } from "react-native";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { resolveRegister, type AgeBand } from "@aivo/learner-ui/presentation";
import type { AnswerRequest, AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell";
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

export interface BandActivityNativeProps {
  scene: ClientSceneSpec;
  learnerAgeBand?: AgeBand | null;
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
}

const silentSound = { cue: () => undefined };

export function BandActivityNative(props: BandActivityNativeProps) {
  const { scene, learnerAgeBand, tutor, awaitingNext, onAnswer, onLearnerEvent, onStuck, online, hostVerdict, hostUnavailable, hostPending } = props;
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
    default:
      return null;
  }

  return (
    <View style={{ width: "100%" }}>
      {activity}
      <BandSupportRailNative ladder={ladder} tutor={tutor} online={online} />
    </View>
  );
}
