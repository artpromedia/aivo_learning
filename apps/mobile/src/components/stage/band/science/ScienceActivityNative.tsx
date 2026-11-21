import { useScienceTranslations } from "../mathMessagesNative";
import { useTranslations } from "@mobile/i18n";
import * as React from "react";
import { AccessibilityInfo, View } from "react-native";
import { Text } from "../../../ApprovedType";
import type { ClientSceneSpec, SceneResponse } from "@aivo/lesson-shell/client";
import { resolveRegister } from "@aivo/learner-ui/presentation";
import { BandSupportRailNative } from "../BandSupportRailNative";
import { useSupportLadderCore } from "@/components/learner/stage/band/useSupportLadderCore";
import { useBandStatus } from "../bandNativeUi";
import type { BandActivityNativeProps } from "../BandActivityNative";
import { NativeScienceVariantScope } from "../../kit/kitNativeUi";
import { AtomBuilderNative } from "./AtomBuilderNative";
import { BondingBuilderNative } from "./BondingBuilderNative";
import { ConversionChainNative } from "./ConversionChainNative";
import { DataClaimNative } from "./DataClaimNative";
import { EquationBalancerNative } from "./EquationBalancerNative";
import { FreeBodyDiagramNative } from "./FreeBodyDiagramNative";
import { GeneticsActivityNative } from "./GeneticsActivityNative";
import { PeriodicTableNative } from "./PeriodicTableNative";
import { ScilabActivityNative } from "./ScilabActivityNative";
import type {
  NativeScienceActivity,
  NativeScienceLevel,
  NativeScienceProps,
} from "./types";

type ScienceProps = Omit<BandActivityNativeProps, "scene"> & {
  scene: ClientSceneSpec;
  presentationLevel?: NativeScienceLevel;
  prefersReducedMotion?: boolean;
};

export function ScienceActivityNative(props: ScienceProps) {
  const {
    scene,
    learnerAgeBand,
    tutor,
    awaitingNext,
    onAnswer,
    onLearnerEvent,
    onStuck,
    online,
    hostVerdict,
    hostUnavailable,
    hostPending,
  } = props;
  const t = useScienceTranslations();
  const tBand = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  const [reducedMotion, setReducedMotion] = React.useState(
    !!props.prefersReducedMotion,
  );
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.().then((value) => {
      if (mounted && props.prefersReducedMotion === undefined) {
        setReducedMotion(value);
      }
    });
    const subscription = AccessibilityInfo.addEventListener?.(
      "reduceMotionChanged",
      setReducedMotion,
    );
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, [props.prefersReducedMotion]);
  const ladder = useSupportLadderCore({
    scene,
    onSubmit: (response, options) => onAnswer(response, "tap", options),
    onLearnerEvent,
    onStuck,
    online,
    hostVerdict,
    hostUnavailable,
    hostPending,
    t: tBand as never,
    tStage: tStage as never,
  });
  const { check, checking } = useBandStatus(scene, ladder, tBand as never);
  const activity = scene.scienceActivity;
  if (!activity) return null;
  const register = resolveRegister({
    learnerAge: learnerAgeBand ?? null,
    contentBand: scene.band,
  }).register;
  const presentationLevel = props.presentationLevel ?? "STANDARD";
  const common = {
    scene,
    register,
    locked: ladder.pending || ladder.resolved || awaitingNext || checking,
    reducedMotion,
    presentationLevel,
    onSubmit: (response: SceneResponse) => {
      void check(response, scene.oops ?? t("tryAgain"));
    },
  };
  const pattern =
    presentationLevel === "PRE_SYMBOLIC" ? (
      <Text accessibilityRole="text">{t("preSymbolicFallback")}</Text>
    ) : (
      renderPattern(activity, common)
    );
  const workedExample = (() => {
    switch (activity.kind) {
      case "scilab":
        return null;
      case "atom":
        return { input: t("particle.p"), value: activity.start?.p ?? 6 };
      case "periodic":
        return { input: t("periodicGrid"), value: 18 };
      case "bonding":
        return { input: t("bonding.title"), value: activity.ligands.length };
      case "balance-eq":
        return { input: t("balance.title"), value: 1 };
      case "stoich":
        return { input: t("factorChain"), value: 1 };
      case "genetics":
        return activity.mode === "punnett"
          ? {
              input: t("genetics.punnett"),
              value: activity.parents.join(" × "),
            }
          : activity.mode === "pedigree"
            ? {
                input: t("genetics.pedigree"),
                value: activity.individuals.length,
              }
            : { input: t("genetics.codon"), value: activity.template };
      case "vectors":
        return {
          input: t("vectors.title"),
          value: activity.forces?.length ?? 0,
        };
      case "datasets":
        return { input: t("dataTable"), value: activity.rows.length };
    }
  })();
  return (
    <View style={{ width: "100%" }} testID={`science-${activity.kind}`}>
      <NativeScienceVariantScope level={presentationLevel}>
        {presentationLevel === "SUPPORTED" && workedExample && (
          <Text testID="science-worked-example">
            {t("workedExample", workedExample)}
          </Text>
        )}
        {pattern}
      </NativeScienceVariantScope>
      <BandSupportRailNative ladder={ladder} tutor={tutor} online={online} />
    </View>
  );
}

function renderPattern(
  activity: NativeScienceActivity,
  common: Omit<NativeScienceProps<NativeScienceActivity["kind"]>, "activity">,
) {
  switch (activity.kind) {
    case "scilab":
      return <ScilabActivityNative {...common} activity={activity} />;
    case "atom":
      return <AtomBuilderNative {...common} activity={activity} />;
    case "periodic":
      return <PeriodicTableNative {...common} activity={activity} />;
    case "bonding":
      return <BondingBuilderNative {...common} activity={activity} />;
    case "balance-eq":
      return <EquationBalancerNative {...common} activity={activity} />;
    case "stoich":
      return <ConversionChainNative {...common} activity={activity} />;
    case "genetics":
      return <GeneticsActivityNative {...common} activity={activity} />;
    case "vectors":
      return <FreeBodyDiagramNative {...common} activity={activity} />;
    case "datasets":
      return <DataClaimNative {...common} activity={activity} />;
  }
}

export {
  AtomBuilderNative as AtomNative,
  BondingBuilderNative as BondingNative,
  ConversionChainNative as StoichiometryNative,
  DataClaimNative as DatasetsNative,
  EquationBalancerNative as BalanceEquationNative,
  FreeBodyDiagramNative as VectorsNative,
  GeneticsActivityNative as GeneticsNative,
  PeriodicTableNative as PeriodicNative,
  ScilabActivityNative as ScilabNative,
};
